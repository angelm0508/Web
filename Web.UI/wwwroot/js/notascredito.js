$(function () {
    // ---- Constantes propias del documento (en la nota de credito de proveedor cambian estas lineas) ----
    const TIPO_BASE = 6;   // BaseTipo de la factura base: 6 = Factura de venta
    // ---- fin de constantes ----

    const esc = v => $('<div>').text(v ?? '').html();

    const datosPermisosEl = document.getElementById('datosPermisosNotasCredito');
    const permisos = datosPermisosEl ? JSON.parse(datosPermisosEl.textContent) : { actualizar: true, eliminar: true };

    const tabla = $('#tblNotasCredito').DataTable({
        ajax: { url: '/NotasCredito/ObtenerTodos', dataSrc: App.dataSrcTabla },
        columns: [
            { data: 'numDoc' },
            { data: 'docType', render: d => d === 'I' ? 'Artículos' : 'Concepto' },
            { data: 'nombreSn', render: (d, t, row) => esc(d || row.codigoSn || '') },
            { data: 'fechaDoc', render: d => d ? new Date(d).toLocaleDateString() : '' },
            {
                data: 'cancelado',
                render: d => d === 'S'
                    ? '<span class="badge text-bg-danger">Cancelado</span>'
                    : '<span class="badge text-bg-success">Abierto</span>'
            },
            { data: 'totalDoc', render: d => d != null ? Number(d).toFixed(2) : '' },
            {
                data: 'entry', orderable: false, className: 'text-end',
                render: entry => `
                    <button class="btn btn-sm btn-outline-primary btn-editar" data-entry="${entry}"${permisos.actualizar ? '' : ' title="Ver"'}><i class="fa-solid ${permisos.actualizar ? 'fa-pen' : 'fa-eye'}"></i></button>
                    ${permisos.eliminar ? `<button class="btn btn-sm btn-outline-danger btn-eliminar" data-entry="${entry}"><i class="fa-solid fa-trash"></i></button>` : ''}
                `
            }
        ],
        dom: App.domTablaFija,
        language: App.datatableEsEs
    });

    function recargarTabla() { tabla.ajax.reload(null, false); }

    function abrirModal(html) {
        $('#contenidoModal').html(html);
        sucursalLinea = null;
        $('#modalFormulario').off('.autocompletar'); // limpia los listeners de la apertura anterior antes de que los buscadores registren los suyos
        bootstrap.Modal.getOrCreateInstance(document.getElementById('modalFormulario')).show();
        App.direccionesDocumento.iniciar($('#direccionesDocumento'));
        inicializarSerie();
        inicializarBuscadorSocio();
        inicializarDetalle();
        aplicarModo();
        cargarFacturasBase();
    }

    function cerrarModal() {
        bootstrap.Modal.getOrCreateInstance(document.getElementById('modalFormulario')).hide();
    }

    // --- Tipo de nota: por artículos (I, mueve inventario) o por concepto (S) ---

    function porArticulos() {
        return $('#DocType').val() === 'I';
    }

    // Muestra u oculta lo propio de cada modo: columnas y panel de artículo, aviso de inventario y etiqueta.
    function aplicarModo() {
        const art = porArticulos();
        $('.col-articulo').toggleClass('d-none', !art);
        $('#grupoArticulo').toggleClass('d-none', !art);
        $('#avisoInventario').toggleClass('d-none', !art);
        $('#lblDetDescripcion').text(art ? 'Descripción (opcional)' : 'Descripción del concepto');
    }

    $(document).on('change', '#DocType', async function () {
        if (esEdicionDetalle()) return;
        const nuevo = $('#DocType').val();

        if (lineasLocales.length > 0) {
            const ok = await Swal.fire({
                icon: 'question',
                title: '¿Cambiar el tipo de nota?',
                text: 'Se quitarán las líneas ya cargadas.',
                showCancelButton: true,
                confirmButtonText: 'Cambiar',
                cancelButtonText: 'Cancelar'
            }).then(r => r.isConfirmed);
            if (!ok) {
                $('#DocType').val(nuevo === 'I' ? 'S' : 'I');
                return;
            }
            lineasLocales = [];
            lineaEnEdicionId = null;
            $('#panelLineaDetalle').addClass('d-none');
            // Las líneas de la factura base eran del modo anterior: se descarta la referencia.
            if (hayFacturaBase()) quitarFacturaBase();
        } else {
            // Sin líneas: lo que haya quedado a medias en el panel era del modo anterior.
            limpiarPanelLinea();
            $('#panelLineaDetalle').addClass('d-none');
        }

        aplicarModo();
        lotesLinea.alElegirArticulo(null); // los lotes de la captura eran del modo anterior; refresca el botón
        pintarDetalle();
    });

    // --- Socio de negocio ---

    function inicializarBuscadorSocio() {
        if ($('#CodigoSnTexto').length === 0) return;
        App.autocompletar({
            texto: $('#CodigoSnTexto'),
            oculto: $('#CodigoSn'),
            lista: $('#CodigoSnResultados'),
            error: $('#CodigoSnError'),
            endpoint: '/NotasCredito/BuscarSocios',
            obtenerCodigo: s => s.codigo ?? s.Codigo,
            obtenerEtiqueta: s => `${s.codigo ?? s.Codigo} - ${s.nombre ?? s.Nombre}`,
            onSeleccion: s => {
                $('#NombreSn').val(s ? (s.nombre ?? s.Nombre) : '');
                App.direccionesDocumento.cambiarSocio(s ? (s.codigo ?? s.Codigo) : ''); // sin await: el resto no espera
                // NIT del socio: sugerido al elegirlo; el usuario puede cambiarlo al crear (queda fijo al editar: el campo es de solo lectura).
                if (!$('#Nit').prop('readonly')) $('#Nit').val(s ? (s.nit ?? s.Nit ?? '') : '');
                // La lista de precio del socio se usa al elegir artículos (modo por artículos).
                listaPrecioSocio = s ? (s.numLstPrecio ?? s.NumLstPrecio ?? null) : null;
                // La factura base pertenece al socio anterior: se descarta y se recarga la lista del nuevo.
                if (hayFacturaBase()) quitarFacturaBase();
                cargarFacturasBase();
            }
        });
    }

    // --- Botones de la lista ---

    $('#btnNuevo').on('click', async function () {
        const html = await $.get('/NotasCredito/FormularioCrear');
        abrirModal(html);
    });

    $('#tblNotasCredito').on('click', '.btn-editar', async function () {
        const entry = $(this).data('entry');
        const html = await $.get('/NotasCredito/FormularioEditar', { entry });
        abrirModal(html);
    });

    $('#tblNotasCredito').on('click', '.btn-eliminar', async function () {
        const entry = $(this).data('entry');
        const confirmado = await App.confirmarEliminar(`Se eliminará la nota de crédito #${entry}. Solo se pueden eliminar notas ya canceladas.`);
        if (!confirmado) return;

        const respuesta = await App.eliminar(`/NotasCredito/Eliminar?entry=${entry}`);
        if (!respuesta.resultado) {
            App.mostrarError(respuesta.mensaje);
            return;
        }
        App.mostrarExito('Nota de crédito eliminada correctamente.');
        recargarTabla();
    });

    $(document).on('click', '#btnCancelarDocNotaCredito', async function () {
        const entry = $(this).data('entry');
        const mensaje = porArticulos()
            ? 'Se cancelará este documento y el inventario se revertirá. Esta acción no se puede deshacer.'
            : 'Se cancelará este documento. Esta acción no se puede deshacer.';
        const confirmado = await App.confirmarEliminar(mensaje);
        if (!confirmado) return;

        const $btn = $(this).prop('disabled', true);
        try {
            const respuesta = await App.enviarJson(`/NotasCredito/Editar?entry=${entry}`, 'POST', { Cancelado: 'S' });
            if (!respuesta.resultado) {
                App.mostrarError(respuesta.mensaje);
                return;
            }
            cerrarModal();
            App.mostrarExito('Documento cancelado.');
            recargarTabla();
        } finally {
            $btn.prop('disabled', false);
        }
    });

    // --- Serie de numeración (solo aplica al crear) ---

    function inicializarSerie() {
        const $sel = $('#selectSerieNotaCredito');
        if ($sel.length === 0) return;

        const datosEl = document.getElementById('datosSeriesNotaCredito');
        const series = datosEl ? (JSON.parse(datosEl.textContent) || []) : [];

        $sel.html('');
        series.forEach(s => {
            const serie = s.serie ?? s.Serie;
            const nombre = s.nombreSerie ?? s.NombreSerie;
            const manual = s.manual ?? s.Manual;
            const sigNumero = s.sigNumero ?? s.SigNumero;
            $sel.append($('<option>').val(serie).text(nombre).attr('data-manual', manual).attr('data-sig-numero', sigNumero ?? '').attr('data-sucursal', s.codSucursal ?? s.CodSucursal ?? ''));
        });

        // Preselecciona la serie "por defecto" del objeto; si no esta entre las opciones, la primera.
        const serieDefecto = $sel.data('serie-defecto');
        const tieneSerieDefecto = serieDefecto !== undefined && serieDefecto !== '' &&
            $sel.find(`option[value="${serieDefecto}"]`).length > 0;
        if (tieneSerieDefecto) {
            $sel.val(String(serieDefecto));
        } else if ($sel.find('option').length > 0) {
            $sel.prop('selectedIndex', 0);
        }

        actualizarNumDocSegunSerie();
    }

    function esSerieManual() {
        const $sel = $('#selectSerieNotaCredito');
        if ($sel.length === 0 || !$sel.val()) return true;
        return $sel.find('option:selected').attr('data-manual') === 'S';
    }

    function actualizarNumDocSegunSerie() {
        const $numDoc = $('#NumDoc');
        if ($numDoc.length === 0) return;

        if (esSerieManual()) {
            $numDoc.val('').prop('disabled', false).attr('placeholder', '');
        } else {
            const sigNumero = $('#selectSerieNotaCredito').find('option:selected').attr('data-sig-numero');
            $numDoc.val(sigNumero ?? '').prop('disabled', true).attr('placeholder', 'Se generará al guardar');
        }
    }

    $(document).on('change', '#selectSerieNotaCredito', actualizarNumDocSegunSerie);

    // --- Guardar ---

    $(document).on('click', '#btnGuardarNotaCredito', async function () {
        const $boton = $(this);
        const esEdicion = $boton.data('edicion') === true || $boton.data('edicion') === 'true';
        const entry = $boton.data('entry');

        if (esEdicion) {
            // En edición solo se puede cambiar el comentario (las líneas y el encabezado quedan fijos).
            $boton.prop('disabled', true);
            try {
                const respuesta = await App.enviarJson(`/NotasCredito/Editar?entry=${entry}`, 'POST', {
                    Cancelado: 'N',
                    Comentario: $('#Comentario').val()
                });
                if (!respuesta.resultado) {
                    App.mostrarError(respuesta.mensaje);
                    return;
                }
                cerrarModal();
                App.mostrarExito('Nota de crédito actualizada correctamente.');
                recargarTabla();
            } finally {
                $boton.prop('disabled', false);
            }
            return;
        }

        if (!$('#selectSerieNotaCredito').val()) {
            App.mostrarError('Debes seleccionar una serie.');
            return;
        }
        if (!$('#DocType').val()) {
            App.mostrarError('Selecciona el tipo de nota.');
            return;
        }
        if (!$('#CodigoSn').val()) {
            App.mostrarError('Selecciona un socio de negocio.');
            return;
        }
        if (!$('#MonedaDoc').val()) {
            App.mostrarError('Selecciona una moneda.');
            return;
        }
        if (lineasLocales.length === 0) {
            App.mostrarError('Agrega al menos una línea al documento.');
            return;
        }
        if (porArticulos() && lineasLocales.some(l => !(l.CodArticulo && l.CodAlmacen))) {
            App.mostrarError('Todas las líneas de una nota por artículos deben tener artículo y almacén.');
            return;
        }

        // Va antes de recolectar: puede reintentar la carga o preguntar al usuario (botón inactivo: sin doble guardado).
        $boton.prop('disabled', true);
        const direcciones = await App.direccionesDocumento.prepararGuardado();
        $boton.prop('disabled', false);
        if (!direcciones.continuar) return;

        // El número de documento no se pide para series no manuales: el servidor lo calcula al registrar.
        const datos = App.recolectarFormulario('#formNotaCredito');
        if (direcciones.direcciones) datos.Direcciones = direcciones.direcciones;
        // Texto vacío (no null): con las dos direcciones vacías la API respetaría el texto del socio anterior.
        if (direcciones.socioReemplazado) datos.Direccion = '';
        datos.Serie = $('#selectSerieNotaCredito').val();
        datos.DocType = $('#DocType').val();

        const baseEntry = Number($('#baseEntry').val()) || null;
        datos.BaseTipo = baseEntry ? TIPO_BASE : -1;
        datos.BaseEntry = baseEntry;

        const totales = calcularTotalesDesdeLineas(lineasLocales);
        datos.TotalBruto = totales.totalBruto;
        datos.TotalDesc = totales.totalDesc;
        datos.TotalImp = totales.totalImp;
        datos.TotalDoc = totales.totalDoc;
        datos.Lineas = lineasLocales.map(App.sinCamposInternos);

        $boton.prop('disabled', true);
        try {
            const respuesta = await App.enviarJson('/NotasCredito/Crear', 'POST', datos);
            if (!respuesta.resultado) {
                App.mostrarError(respuesta.mensaje);
                return;
            }

            const sufijoNumDoc = respuesta.numDoc != null ? ` No. documento: ${respuesta.numDoc}.` : '';
            await App.mostrarExito(`Nota de crédito creada correctamente.${sufijoNumDoc}`);
            cerrarModal();
            recargarTabla();
        } finally {
            $boton.prop('disabled', false);
        }
    });

    // --- Factura base (opcional, solo al crear) ---

    // Saldo acreditable de la factura base cargada (null = sin base); el servidor es quien rechaza si se excede.
    let baseDisponible = null;

    const TEXTO_SIN_BASE = 'Sin factura o nota de débito base: puedes crear la nota libremente.';
    const TEXTO_SIN_SALDO = '(todas las facturas y notas de débito de este socio ya están acreditadas por completo)';

    function actualizarAlertaExceso() {
        const $a = $('#alertaExcedeBase');
        if ($a.length === 0) return;
        const total = Number($('#TotalDoc').val()) || 0;
        const excede = baseDisponible !== null && total > baseDisponible + 0.005;
        $a.toggleClass('d-none', !excede);
        if (excede) {
            $a.text(`El total (${total.toFixed(2)}) excede lo disponible para acreditar de la factura base (${baseDisponible.toFixed(2)}). El servidor rechazará la nota.`);
        }
    }

    // Invalida la respuesta de «Cargar» si mientras tanto cambió el formulario o la selección.
    let cargaBase = 0;
    let textoDeBase = null; // el texto que la factura base puso en «Direccion»

    function hayFacturaBase() {
        return !!$('#baseEntry').val();
    }

    function quitarFacturaBase() {
        cargaBase++;
        $('#baseEntry').val('');
        // El texto que trajo la factura base se va con ella.
        if (textoDeBase !== null) {
            if ($('#Direccion').val() === textoDeBase) $('#Direccion').val('');
            textoDeBase = null;
            App.direccionesDocumento.ocultarTextoRegistrado();
        }
        baseDisponible = null;
        actualizarAlertaExceso();
        $('#textoFacturaBase').text(TEXTO_SIN_BASE);
        $('#btnQuitarFacturaBase').addClass('d-none');
        $('#selectFacturaBase').val('');
        $('#btnCargarFacturaBase').prop('disabled', true);
        descartarLotesDeOtraBase();
    }

    // Los lotes elegidos con una factura base no sirven para otra: se quitan de las líneas ya agregadas.
    function descartarLotesDeOtraBase() {
        const base = Number($('#baseEntry').val()) || null;
        lineasLocales.forEach(l => { if ((l._facturaBase ?? null) !== base) delete l.Lotes; });
        lotesLinea.refrescar();
        pintarDetalle();
    }

    async function cargarFacturasBase() {
        cargaBase++; // formulario recién abierto u otro socio
        const $sel = $('#selectFacturaBase');
        if ($sel.length === 0) return;

        baseDisponible = null;
        actualizarAlertaExceso();
        const codigoSn = $('#CodigoSn').val();
        $('#btnCargarFacturaBase').prop('disabled', true);
        if (!hayFacturaBase()) $('#textoFacturaBase').text(TEXTO_SIN_BASE);   // limpia el aviso de otro socio
        if (!codigoSn) {
            $sel.html('<option value="">-- Selecciona un socio para ver sus facturas y notas de débito --</option>').prop('disabled', true);
            return;
        }

        let lista = [];
        try {
            const respuesta = await $.get('/NotasCredito/BuscarFacturasBase', { codigoSn });
            if ($('#CodigoSn').val() !== codigoSn) return;   // respuesta atrasada de un socio anterior
            lista = (respuesta.resultado && respuesta.dato) ? respuesta.dato : [];
        } catch (e) {
            if ($('#CodigoSn').val() !== codigoSn) return;
        }

        $sel.html('<option value="">-- Sin factura ni nota de débito base --</option>').prop('disabled', false);
        // Solo se ofrecen las facturas que todavia tienen saldo acreditable.
        const conSaldo = lista.filter(f => Number(f.disponible ?? 0) > 0);
        if (lista.length > 0 && conSaldo.length === 0 && !hayFacturaBase()) $('#textoFacturaBase').text(TEXTO_SIN_SALDO);
        conSaldo.forEach(f => {
            const fecha = f.fechaDoc ? new Date(f.fechaDoc).toLocaleDateString() : '';
            const total = f.totalDoc != null ? Number(f.totalDoc).toFixed(2) : '';
            const disponible = Number(f.disponible).toFixed(2);
            const tipoDoc = f.docSubType && f.docSubType !== '--' ? 'Nota de débito' : 'Factura';
            $sel.append($('<option>').val(f.entry).text(`${tipoDoc} #${f.numDoc} - ${fecha} - ${f.monedaDoc ?? ''} ${total} (disponible: ${disponible})`));
        });
    }

    $(document).on('change', '#selectFacturaBase', function () {
        cargaBase++;
        $('#btnCargarFacturaBase').prop('disabled', !$('#selectFacturaBase').val());
    });

    $(document).on('click', '#btnCargarFacturaBase', async function () {
        const entry = $('#selectFacturaBase').val();
        if (!entry) return;

        if (lineasLocales.length > 0) {
            const ok = await Swal.fire({
                icon: 'question',
                title: '¿Reemplazar las líneas?',
                text: 'Las líneas actuales se reemplazarán por las de la factura o nota de débito seleccionada.',
                showCancelButton: true,
                confirmButtonText: 'Reemplazar',
                cancelButtonText: 'Cancelar'
            }).then(r => r.isConfirmed);
            if (!ok) return;
        }

        const carga = ++cargaBase;
        const respuesta = await $.get('/NotasCredito/ObtenerFacturaBase', { entry });
        if (carga !== cargaBase || !$('#modalFormulario').hasClass('show')) return; // respuesta atrasada
        if (!respuesta.resultado || !respuesta.dato) {
            App.mostrarError(respuesta.mensaje || 'No se pudo cargar la factura o nota de débito.');
            return;
        }

        const factura = respuesta.dato;

        // Por artículos: las líneas conservan artículo, almacén y unidad de la factura (las de concepto de la base se omiten).
        // Por concepto: solo el texto y los importes.
        const art = porArticulos();
        const lineasBase = (factura.lineas || []).filter(l => !art || (l.codArticulo && l.codAlmacen));
        if (art && lineasBase.length === 0) {
            // Solo trae conceptos: no se deja una referencia base sin líneas.
            App.mostrarError('La factura base no tiene líneas de artículo: use una nota por concepto o elija otra factura.');
            return;
        }

        $('#baseEntry').val(factura.entry);
        baseDisponible = Number(factura.disponible ?? 0);
        $('#textoFacturaBase').text(`Basada en la factura o nota de débito #${factura.numDoc}. Disponible para acreditar: ${baseDisponible.toFixed(2)}. Puedes ajustar las líneas antes de guardar.`);
        $('#btnQuitarFacturaBase').removeClass('d-none');

        const monedaExiste = $('#MonedaDoc option').filter((_, o) => o.value === factura.monedaDoc).length > 0;
        if (factura.monedaDoc && monedaExiste) $('#MonedaDoc').val(factura.monedaDoc);
        textoDeBase = factura.direccion ?? '';
        $('#Direccion').val(textoDeBase);
        // Primero el socio: así un aviso posterior con el mismo código no cuenta como cambio y no pisa las de la factura.
        App.direccionesDocumento.cambiarSocio(factura.codigoSn ?? $('#CodigoSn').val());
        App.direccionesDocumento.cargar(factura.direcciones, factura.direccion);
        if (factura.nit && !$('#Nit').prop('readonly')) $('#Nit').val(factura.nit);   // la nota lleva el NIT de la factura que acredita o debita

        lineasLocales = lineasBase
            .map(l => ({
                ...(art ? { CodArticulo: l.codArticulo, CodAlmacen: l.codAlmacen, UomEntry: l.uomEntry, _cantidadBase: l.cantidad } : {}),
                ...(art ? { _gestLote: l.gestLote === 'S' } : {}),
                Descripcion: l.descripcion,
                Cantidad: l.cantidad,
                Precio: l.precio,
                PrecioBruto: l.precioBruto,
                PrctjeDesc: l.prctjeDesc ?? 0,
                CodigoImpuesto: l.codigoImpuesto,
                Impuesto: l.impuesto,
                TotalLinea: l.totalLinea,
                _id: proximoIdLocal++
            }));
        // La factura base solo trae UomEntry: se completan código y factor de la UM (para la columna UM y el precio al editar).
        if (art) await App.completarUnidadesLineas(lineasLocales);
        lineaEnEdicionId = null;
        $('#panelLineaDetalle').addClass('d-none');
        lotesLinea.refrescar(); // cambió la factura base
        pintarDetalle();
    });

    $(document).on('click', '#btnQuitarFacturaBase', quitarFacturaBase);

    // --- Detalle: en creación se administra localmente; en edición es de solo lectura ---

    let lineasLocales = [];
    let lineasRemotas = [];
    let proximoIdLocal = 1;
    let lineaEnEdicionId = null;
    let tasaImpuestoSeleccionado = 0;
    let buscadorImpuesto;
    let buscadorArticuloCod, buscadorArticuloDesc, buscadorAlmacen, selectorUnidad;
    const lotesLinea = App.lotesDeLinea({
        modo: 'entrada', tabla: '#tblDetalleNotaCredito',
        campoAlmacen: '#detCodAlmacen', propiedadAlmacen: 'CodAlmacen',
        cantidadBase: () => selectorUnidad ? selectorUnidad.leer()._cantidadBase : 0,
        lineas: () => esEdicionDetalle() ? lineasRemotas : lineasLocales,
        activo: () => !esEdicionDetalle() && porArticulos(),
        // Devolución del cliente: admite vencidos y bloqueados; con factura base los lotes son opcionales.
        devolucionCliente: () => Number($('#baseEntry').val()) || null
    });

    // Sucursal del documento: al cambiarla (no en el primer aviso) el almacén de la línea en edición puede quedar ajeno y se limpia.
    let sucursalLinea = null;
    $(document).on('sucursal-documento:cambio', (e, datos) => {
        const codigo = (datos && datos.codigo) || '';
        const cambio = sucursalLinea !== null && sucursalLinea !== codigo;
        sucursalLinea = codigo;
        if (cambio && buscadorAlmacen) buscadorAlmacen.establecer(null);
    });
    let sincronizandoArticulo = false;
    let listaPrecioSocio = null;

    function esEdicionDetalle() {
        const v = $('#tblDetalleNotaCredito').data('es-edicion');
        return v === true || v === 'true';
    }

    function inicializarDetalle() {
        lineasLocales = [];
        lineasRemotas = [];
        proximoIdLocal = 1;
        lineaEnEdicionId = null;
        tasaImpuestoSeleccionado = 0;
        listaPrecioSocio = null;

        if ($('#tblDetalleNotaCredito').length === 0) return;

        const codSnActual = $('#CodigoSn').val();
        if (codSnActual) {
            App.obtenerListaDeSocio(codSnActual).then(n => { listaPrecioSocio = n; });
        }

        buscadorImpuesto = App.autocompletar({
            texto: $('#detCodigoImpuestoTexto'), oculto: $('#detCodigoImpuesto'),
            lista: $('#detCodigoImpuestoResultados'), error: $('#detCodigoImpuestoError'),
            endpoint: '/NotasCredito/BuscarImpuestos',
            obtenerCodigo: i => i.codigo ?? i.Codigo,
            obtenerEtiqueta: i => `${i.nombre ?? i.Nombre} (${i.tasa ?? i.Tasa ?? 0}%)`,
            minCaracteres: 0,
            onSeleccion: i => {
                tasaImpuestoSeleccionado = i ? Number(i.tasa ?? i.Tasa ?? 0) : 0;
                recalcularLinea();
            }
        });

        if ($('#detArtCodTexto').length > 0) {
            buscadorArticuloCod = App.autocompletar({
                texto: $('#detArtCodTexto'), oculto: $('#detCodArticulo'),
                lista: $('#detArtCodResultados'), error: $('#detArtCodError'),
                endpoint: '/NotasCredito/BuscarArticulosPorCodigo',
                obtenerCodigo: a => a.codigo ?? a.Codigo,
                obtenerEtiqueta: a => `${a.codigo ?? a.Codigo} - ${a.nombre ?? a.Nombre}`,
                onSeleccion: a => aplicarArticuloSeleccionado(a, 'cod')
            });
            buscadorArticuloDesc = App.autocompletar({
                texto: $('#detArtDescTexto'), oculto: $('#detCodArticulo'),
                lista: $('#detArtDescResultados'), error: $('#detArtDescError'),
                endpoint: '/NotasCredito/BuscarArticulos',
                obtenerCodigo: a => a.codigo ?? a.Codigo,
                obtenerEtiqueta: a => `${a.nombre ?? a.Nombre} (${a.codigo ?? a.Codigo})`,
                onSeleccion: a => aplicarArticuloSeleccionado(a, 'desc')
            });
            selectorUnidad = App.unidadesLinea({
                select: $('#detUomEntry'),
                textoBase: $('#detCantidadBaseTexto'),
                inputCantidad: $('#detCantidad'),
                inputPrecio: $('#detPrecio'),
                onCambio: recalcularLinea
            });
            buscadorAlmacen = App.autocompletar({
                texto: $('#detCodAlmacenTexto'), oculto: $('#detCodAlmacen'),
                lista: $('#detCodAlmacenResultados'), error: $('#detCodAlmacenError'),
                endpoint: '/NotasCredito/BuscarAlmacenes',
                parametros: () => ({ sucursal: App.sucursalDocumento.actual() }),
                obtenerCodigo: al => al.codigo ?? al.Codigo,
                obtenerEtiqueta: al => `${al.codigo ?? al.Codigo} - ${al.nombre ?? al.Nombre}`
            });
        }

        if (esEdicionDetalle()) {
            cargarDetalleRemoto();
        } else {
            pintarDetalle();
        }
    }

    async function cargarDetalleRemoto() {
        const entry = $('#tblDetalleNotaCredito').data('entry');
        const respuesta = await $.get('/NotasCredito/ObtenerDetalle', { entry });
        lineasRemotas = (respuesta.resultado && respuesta.dato) ? respuesta.dato : [];
        pintarDetalle();
    }

    // Redondeo a 2 decimales alejado de cero y a prueba de coma flotante: igual que Math.Round(..., 2, AwayFromZero) del servidor.
    const r2 = x => Math.sign(x) * Math.round(Number((Math.abs(x) * 100).toPrecision(15))) / 100;

    function calcularTotalesDesdeLineas(lista) {
        let totalBruto = 0, totalDesc = 0, totalImp = 0, totalDoc = 0;
        lista.forEach(l => {
            const cantidad = Number(l.cantidad ?? l.Cantidad ?? 0);
            const precio = Number(l.precio ?? l.Precio ?? 0);
            const prctjeDesc = Number(l.prctjeDesc ?? l.PrctjeDesc ?? 0);
            const impuesto = Number(l.impuesto ?? l.Impuesto ?? 0);
            // Igual que el servidor: bruto y descuento se redondean por linea; el impuesto es el de la linea (ya redondeado).
            const bruto = r2(cantidad * precio);
            const desc = r2(bruto * prctjeDesc / 100);
            totalBruto += bruto;
            totalDesc += desc;
            totalImp += impuesto;
            totalDoc += (bruto - desc + impuesto);
        });
        return {
            totalBruto: totalBruto.toFixed(2),
            totalDesc: totalDesc.toFixed(2),
            totalImp: totalImp.toFixed(2),
            totalDoc: totalDoc.toFixed(2)
        };
    }

    function pintarDetalle() {
        const $tbody = $('#tblDetalleNotaCredito tbody');
        if ($tbody.length === 0) return;

        const lista = esEdicionDetalle() ? lineasRemotas : lineasLocales;
        const art = porArticulos();

        if (esEdicionDetalle()) {
            // Ver/editar: los totales del encabezado son los guardados (vienen del modelo); no se recalculan en el cliente.
            ['#TotalBruto', '#TotalImp', '#TotalDoc'].forEach(id => {
                const guardado = $(id).val();
                if (guardado !== '' && !isNaN(Number(guardado))) $(id).val(Number(guardado).toFixed(2));
            });
        } else {
            const totales = calcularTotalesDesdeLineas(lista);
            $('#TotalBruto').val(totales.totalBruto);
            $('#TotalImp').val(totales.totalImp);
            $('#TotalDoc').val(totales.totalDoc);
        }
        actualizarAlertaExceso();

        if (lista.length === 0) {
            $tbody.html(`<tr><td colspan="${art ? 9 : 7}" class="text-center text-muted">Sin líneas de detalle</td></tr>`);
            return;
        }

        $tbody.html(lista.map((linea, indice) => {
            const codArticulo = linea.codArticulo ?? linea.CodArticulo;
            const verArticulos = $('#tblDetalleNotaCredito').data('ver-articulos') === true;
            const codAlmacen = linea.codAlmacen ?? linea.CodAlmacen;
            const descripcion = linea.descripcion ?? linea.Descripcion;
            const cantidad = linea.cantidad ?? linea.Cantidad;
            const precio = linea.precio ?? linea.Precio;
            const prctjeDesc = linea.prctjeDesc ?? linea.PrctjeDesc;
            const impuesto = linea.impuesto ?? linea.Impuesto;
            const totalLinea = linea.totalLinea ?? linea.TotalLinea;
            // En edición las líneas son de solo lectura: no se pintan botones por fila.
            const acciones = esEdicionDetalle() ? '' : `
                        <button type="button" class="btn btn-sm btn-outline-primary btn-editar-linea" data-id="${linea._id}"><i class="fa-solid fa-pen"></i></button>
                        <button type="button" class="btn btn-sm btn-outline-danger btn-eliminar-linea" data-id="${linea._id}"><i class="fa-solid fa-trash"></i></button>`;
            const celdaArticulo = art
                ? `<td>${verArticulos ? App.enlaceMaestroHtml('articulo', codArticulo) : ''}${esc(codArticulo)}${codAlmacen ? ` <span class="text-muted small">(${esc(codAlmacen)})</span>` : ''}</td>`
                : '';
            const celdaUnidad = art ? `<td>${App.celdaUnidadLinea(linea)}</td>` : '';
            return `
                <tr>
                    ${celdaArticulo}
                    <td>${esc(descripcion)}${lotesLinea.celda(linea, indice, esEdicionDetalle())}</td>
                    ${celdaUnidad}
                    <td>${cantidad ?? ''}</td>
                    <td>${precio != null ? Number(precio).toFixed(2) : ''}</td>
                    <td>${prctjeDesc ?? 0}</td>
                    <td>${impuesto != null ? Number(impuesto).toFixed(2) : '0.00'}</td>
                    <td>${totalLinea != null ? Number(totalLinea).toFixed(2) : ''}</td>
                    <td class="text-end">${acciones}</td>
                </tr>
            `;
        }).join(''));
    }

    // --- Artículo y almacén (modo por artículos) ---

    // Sincroniza las dos cajas de artículo sin re-disparar onSeleccion (establecer() lo haría).
    function setArticuloEnAmbasCajas(item) {
        if (!buscadorArticuloCod) return;
        sincronizandoArticulo = true;
        try {
            buscadorArticuloCod.establecer(item || null);
            buscadorArticuloDesc.establecer(item || null);
            $('#detCodArticulo').val(item ? (item.codigo ?? item.Codigo) : '').trigger('change');
        } finally {
            sincronizandoArticulo = false;
        }
    }

    // Handler de selección del usuario en cualquiera de las dos cajas.
    function aplicarArticuloSeleccionado(a, origen) {
        if (sincronizandoArticulo) return; // corta la recursión de establecer()
        sincronizandoArticulo = true;
        try {
            $('#detCodArticulo').val(a ? (a.codigo ?? a.Codigo) : '').trigger('change');
            if (origen !== 'cod')  buscadorArticuloCod.establecer(a || null);
            if (origen !== 'desc') buscadorArticuloDesc.establecer(a || null);
        } finally {
            sincronizandoArticulo = false;
        }
        lotesLinea.alElegirArticulo(a);
        if (!a) { buscadorAlmacen.establecer(null); if (selectorUnidad) selectorUnidad.limpiar(); return; }
        $('#detDescripcion').val(a.nombre ?? a.Nombre ?? '');
        aplicarPrecioDeArticulo(a);
        aplicarAlmacenDefectoDeArticulo(a);
        recalcularLinea();
    }

    // Coloca en #detPrecio el precio de lista del socio, o el PrecioUnitario base si no hay lista.
    async function aplicarPrecioDeArticulo(a) {
        const base = a.precioUnitario ?? a.PrecioUnitario ?? 0;
        const codArt = a.codigo ?? a.Codigo;
        const pLista = await App.resolverPrecioLista(codArt, listaPrecioSocio);
        const precioBase = pLista != null ? pLista : base;
        $('#detPrecio').val(precioBase);
        if (selectorUnidad) {
            await selectorUnidad.cargarParaArticulo(codArt, { precioUnitarioBase: precioBase });
        }
        recalcularLinea();
    }

    async function aplicarAlmacenDefectoDeArticulo(a) {
        const cod = a.almacenDefecto ?? a.AlmacenDefecto ?? '';
        if (!cod) { buscadorAlmacen.establecer(null); return; }
        const r = await $.get('/NotasCredito/ObtenerAlmacenPorCodigo', { codigo: cod });
        buscadorAlmacen.establecer(r.resultado && r.dato ? r.dato : { codigo: cod, nombre: cod });
    }

    function limpiarPanelLinea() {
        buscadorImpuesto.establecer(null);
        if (buscadorArticuloCod) {
            setArticuloEnAmbasCajas(null);
            buscadorAlmacen.establecer(null);
            if (selectorUnidad) selectorUnidad.limpiar();
        }
        tasaImpuestoSeleccionado = 0;
        $('#detDescripcion').val('');
        $('#detCantidad').val('1');
        $('#detPrecio').val('');
        $('#detPrctjeDesc').val('0');
        $('#detImpuestoMonto').val('');
        $('#detTotalLinea').val('');
        lineaEnEdicionId = null;
        lotesLinea.alElegirArticulo(null);
    }

    /** Recalcula el monto de impuesto y el total de la línea con base en los campos actuales del panel. */
    function recalcularLinea() {
        const cantidad = Number($('#detCantidad').val()) || 0;
        const precio = Number($('#detPrecio').val()) || 0;
        const prctjeDesc = Number($('#detPrctjeDesc').val()) || 0;
        const tasa = tasaImpuestoSeleccionado || 0;

        const bruto = r2(cantidad * precio);
        const desc = r2(bruto * prctjeDesc / 100);
        const subtotal = r2(bruto - desc);
        const impuesto = r2(subtotal * tasa / 100);
        const total = subtotal + impuesto;

        $('#detImpuestoMonto').val(impuesto.toFixed(2));
        $('#detTotalLinea').val(total.toFixed(2));
    }

    $(document).on('input change', '#detCantidad, #detPrecio, #detPrctjeDesc', recalcularLinea);

    $(document).on('click', '#btnNuevaLinea', function () {
        limpiarPanelLinea();
        $('#panelLineaDetalle').removeClass('d-none');
    });

    $(document).on('click', '#btnCancelarLinea', function () {
        $('#panelLineaDetalle').addClass('d-none');
    });

    $(document).on('click', '.btn-editar-linea', async function () {
        const id = Number($(this).data('id'));
        const linea = lineasLocales.find(l => l._id === id);
        if (!linea) return;

        limpiarPanelLinea();
        lineaEnEdicionId = id;

        if (porArticulos()) {
            const codArticulo = linea.CodArticulo ?? linea.codArticulo ?? '';
            const codAlmacen = linea.CodAlmacen ?? linea.codAlmacen ?? '';
            setArticuloEnAmbasCajas(codArticulo ? { codigo: codArticulo, nombre: linea.Descripcion ?? linea.descripcion ?? '' } : null);
            lotesLinea.cargarLinea(linea); // después de establecer el artículo
            if (codAlmacen) {
                const respuestaAlmacen = await $.get('/NotasCredito/ObtenerAlmacenPorCodigo', { codigo: codAlmacen });
                buscadorAlmacen.establecer(respuestaAlmacen.resultado && respuestaAlmacen.dato ? respuestaAlmacen.dato : { codigo: codAlmacen, nombre: codAlmacen });
            } else {
                buscadorAlmacen.establecer(null);
            }
        }

        const codigoImpuesto = linea.CodigoImpuesto ?? linea.codigoImpuesto ?? '';
        if (codigoImpuesto) {
            const respuestaImpuesto = await $.get('/NotasCredito/ObtenerImpuestoPorCodigo', { codigo: codigoImpuesto });
            if (!respuestaImpuesto.resultado || !respuestaImpuesto.dato) {
                App.mostrarError('No se pudo cargar el impuesto de la línea. Vuelve a intentarlo.');
                limpiarPanelLinea();
                return;
            }
            buscadorImpuesto.establecer(respuestaImpuesto.dato);
        }

        $('#detDescripcion').val(linea.Descripcion ?? linea.descripcion ?? '');
        $('#detCantidad').val(linea.Cantidad ?? linea.cantidad ?? 1);
        $('#detPrecio').val(linea.Precio ?? linea.precio ?? '');
        $('#detPrctjeDesc').val(linea.PrctjeDesc ?? linea.prctjeDesc ?? 0);

        if (porArticulos() && selectorUnidad) {
            const codArt = linea.CodArticulo ?? linea.codArticulo ?? '';
            if (codArt) {
                const factorLinea = Number(linea._factorUom ?? linea.factorUom ?? linea.FactorUom ?? 1) || 1;
                const precioLinea = Number(linea.Precio ?? linea.precio ?? 0);
                await selectorUnidad.cargarParaArticulo(codArt, {
                    uomEntryInicial: linea.UomEntry ?? linea.uomEntry,
                    precioUnitarioBase: factorLinea > 0 ? precioLinea / factorLinea : precioLinea,
                    recalcularPrecio: false
                });
            }
        }

        recalcularLinea();
        lotesLinea.refrescar();
        $('#panelLineaDetalle').removeClass('d-none');
    });

    $(document).on('click', '.btn-eliminar-linea', async function () {
        const id = Number($(this).data('id'));

        const confirmado = await App.confirmarEliminar('Se eliminará la línea de detalle seleccionada.');
        if (!confirmado) return;

        lineasLocales = lineasLocales.filter(l => l._id !== id);
        lineaEnEdicionId = null;
        $('#panelLineaDetalle').addClass('d-none');
        pintarDetalle();
    });

    $(document).on('click', '#btnGuardarLinea', function () {
        const art = porArticulos();
        const descripcion = ($('#detDescripcion').val() || '').trim();
        const codArticulo = $('#detCodArticulo').val() || '';
        const codAlmacen = $('#detCodAlmacen').val() || '';
        const codigoImpuesto = $('#detCodigoImpuesto').val() || '';
        const cantidad = Number($('#detCantidad').val());
        const precioTexto = $('#detPrecio').val();
        const prctjeDesc = Number($('#detPrctjeDesc').val()) || 0;

        if (art) {
            if (!codArticulo) {
                App.mostrarError('Selecciona un artículo.');
                return;
            }
            if (!codAlmacen) {
                App.mostrarError('Selecciona un almacén.');
                return;
            }
        } else if (!descripcion) {
            App.mostrarError('Escribe la descripción del concepto.');
            return;
        }
        if (!(cantidad > 0)) {
            App.mostrarError('La cantidad debe ser mayor que 0.');
            return;
        }
        if (precioTexto === '' || Number(precioTexto) < 0) {
            App.mostrarError('Escribe un precio válido (0 o mayor).');
            return;
        }
        if (prctjeDesc < 0 || prctjeDesc > 100) {
            App.mostrarError('El descuento debe estar entre 0 y 100.');
            return;
        }
        if (!codigoImpuesto) {
            App.mostrarError('Selecciona un impuesto.');
            return;
        }

        recalcularLinea();
        const precio = Number(precioTexto);
        const linea = {
            ...(art ? { CodArticulo: codArticulo, CodAlmacen: codAlmacen, ...(selectorUnidad ? selectorUnidad.leer() : {}) } : {}),
            Descripcion: descripcion,
            Cantidad: cantidad,
            Precio: precio,
            PrecioBruto: Number((cantidad * precio).toFixed(2)),
            PrctjeDesc: prctjeDesc,
            CodigoImpuesto: codigoImpuesto,
            Impuesto: Number($('#detImpuestoMonto').val()) || 0,
            TotalLinea: Number($('#detTotalLinea').val()) || 0
        };

        const errorLotes = lotesLinea.aplicar(linea);
        if (errorLotes) {
            App.mostrarError(errorLotes);
            return;
        }

        const existe = lineasLocales.some(l => l._id === lineaEnEdicionId);
        if (lineaEnEdicionId !== null && existe) {
            lineasLocales = lineasLocales.map(l => l._id === lineaEnEdicionId ? { ...linea, _id: l._id } : l);
        } else {
            lineasLocales.push({ ...linea, _id: proximoIdLocal++ });
        }

        $('#panelLineaDetalle').addClass('d-none');
        pintarDetalle();
    });
});
