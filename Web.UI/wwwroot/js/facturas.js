$(function () {
    const datosPermisosEl = document.getElementById('datosPermisosFacturas');
    const permisos = datosPermisosEl ? JSON.parse(datosPermisosEl.textContent) : { actualizar: true, eliminar: true, pagar: false };
    const esc = v => $('<div>').text(v ?? '').html();
    const tabla = $('#tblFacturas').DataTable({
        ajax: { url: '/Facturas/ObtenerTodos', dataSrc: App.dataSrcTabla },
        columns: [
            { data: 'numDoc' },
            { data: 'nombreSn', render: (d, t, row) => esc(d || row.codigoSn || '') },
            { data: 'fechaDoc', render: d => d ? new Date(d).toLocaleDateString() : '' },
            { data: 'fechaVencimiento', render: CondicionPagoDoc.renderVence },
            {
                data: 'estadoDoc',
                // La cancelación pone Cancelado='S' + EstadoInv='C' pero deja EstadoDoc='A'
                // (semántica de DocStatus de SAP), así que el estado se decide primero por Cancelado.
                render: (d, t, row) => (row && row.cancelado === 'S')
                    ? '<span class="badge text-bg-danger">Cancelado</span>'
                    : (d === 'C' ? '<span class="badge text-bg-secondary">Cancelado</span>' : '<span class="badge text-bg-success">Abierto</span>')
            },
            { data: 'totalDoc', render: d => d != null ? Number(d).toFixed(2) : '' },
            { data: 'pagado', className: 'text-end', render: (d, t, row) => (row.cancelado === 'S' || d == null) ? '' : Number(d).toFixed(2) },
            { data: 'saldo', className: 'text-end', render: (d, t, row) => (row.cancelado === 'S' || d == null) ? '' : Number(d).toFixed(2) },
            {
                data: 'estadoPago',
                render: (d, t, row) => {
                    if (row.cancelado === 'S' || !d) return '';
                    if (t !== 'display') return d;
                    const clase = d === 'Pagada' ? 'success' : (d === 'Parcial' ? 'warning' : 'secondary');
                    return `<span class="badge text-bg-${clase}">${d}</span>`;
                }
            },
            {
                data: 'entry', orderable: false, className: 'text-end',
                render: (entry, type, row) => `
                    ${permisos.pagar && row.cancelado !== 'S' && row.saldo > 0 ? `<a class="btn btn-sm btn-outline-success" href="/PagosRecibidos/Crear?codigoSn=${encodeURIComponent(row.codigoSn || '')}&facturaEntry=${entry}" title="Registrar pago"><i class="fa-solid fa-hand-holding-dollar"></i></a>` : ''}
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
        $('#modalFormulario').off('.autocompletar'); // limpia los listeners de la apertura anterior antes de que los 4 buscadores registren los suyos
        new bootstrap.Modal('#modalFormulario').show();
        App.direccionesDocumento.iniciar($('#direccionesDocumento'));
        inicializarSerieFactura();
        inicializarBuscadorSocio();
        CondicionPagoDoc.inicializar();
        CreditoDoc.inicializar({ tipo: 'factura' });   // antes del detalle: el detalle informa el total al aviso de crédito
        FacturasPago.inicializar();   // antes del detalle: el detalle informa el total a la sección de pago
        inicializarDetalle();
    }

    function inicializarBuscadorSocio() {
        if ($('#CodigoSnTexto').length === 0) return;
        App.autocompletar({
            texto: $('#CodigoSnTexto'),
            oculto: $('#CodigoSn'),
            lista: $('#CodigoSnResultados'),
            error: $('#CodigoSnError'),
            endpoint: '/Facturas/BuscarSocios',
            obtenerCodigo: s => s.codigo ?? s.Codigo,
            obtenerEtiqueta: s => `${s.codigo ?? s.Codigo} - ${s.nombre ?? s.Nombre}`,
            onSeleccion: async s => {
                $('#NombreSn').val(s ? (s.nombre ?? s.Nombre) : '');
                App.direccionesDocumento.cambiarSocio(s ? (s.codigo ?? s.Codigo) : ''); // sin await: el resto no espera
                // NIT del socio: sugerido al elegirlo; el usuario puede cambiarlo al crear (queda fijo al editar: el campo es de solo lectura).
                if (!$('#Nit').prop('readonly')) $('#Nit').val(s ? (s.nit ?? s.Nit ?? '') : '');
                CondicionPagoDoc.preseleccionar(s ? (s.condicionPago ?? s.CondicionPago ?? null) : null);
                CreditoDoc.alElegirSocio(s ? (s.codigo ?? s.Codigo) : null);
                const nueva = s ? (s.numLstPrecio ?? s.NumLstPrecio ?? null) : null;
                if (nueva === listaPrecioSocio) return;
                listaPrecioSocio = nueva;
                await ofrecerRecalcularLineas();
            }
        });
    }

    $('#btnNuevo').on('click', async function () {
        const html = await $.get('/Facturas/FormularioCrear');
        abrirModal(html);
    });

    $('#tblFacturas').on('click', '.btn-editar', async function () {
        const entry = $(this).data('entry');
        const html = await $.get('/Facturas/FormularioEditar', { entry });
        abrirModal(html);
    });

    $('#tblFacturas').on('click', '.btn-eliminar', async function () {
        const entry = $(this).data('entry');
        const confirmado = await App.confirmarEliminar(`Se eliminará la factura #${entry}.`);
        if (!confirmado) return;

        const respuesta = await App.eliminar(`/Facturas/Eliminar?entry=${entry}`);
        if (!respuesta.resultado) {
            App.mostrarError(respuesta.mensaje);
            return;
        }
        App.mostrarExito('Factura eliminada correctamente.');
        recargarTabla();
    });

    $(document).on('click', '#btnCancelarDocFactura', async function () {
        const entry = $(this).data('entry');
        const confirmado = await App.confirmarEliminar('Se cancelará este documento y el inventario que salió volverá a ingresar. Esta acción no se puede deshacer.');
        if (!confirmado) return;

        const $btn = $(this).prop('disabled', true);
        try {
            const respuesta = await App.enviarJson(`/Facturas/Editar?entry=${entry}`, 'POST', { Cancelado: 'S' });
            if (!respuesta.resultado) {
                App.mostrarError(respuesta.mensaje);
                return;
            }
            bootstrap.Modal.getInstance(document.getElementById('modalFormulario')).hide();
            App.mostrarExito('Documento cancelado. El inventario fue revertido.');
            recargarTabla();
        } finally {
            $btn.prop('disabled', false);
        }
    });

    // --- Serie de numeración para generar el número de documento (solo aplica al crear) ---

    function inicializarSerieFactura() {
        const $sel = $('#selectSerieFactura');
        if ($sel.length === 0) return;

        const datosEl = document.getElementById('datosSeriesFactura');
        const series = datosEl ? (JSON.parse(datosEl.textContent) || []) : [];

        $sel.html('');
        series.forEach(s => {
            const serie = s.serie ?? s.Serie;
            const nombre = s.nombreSerie ?? s.NombreSerie;
            const manual = s.manual ?? s.Manual;
            const sigNumero = s.sigNumero ?? s.SigNumero;
            $sel.append(`<option value="${serie}" data-manual="${manual}" data-sig-numero="${sigNumero ?? ''}">${nombre}</option>`);
            $sel.find('option').last().attr('data-sucursal', s.codSucursal ?? s.CodSucursal ?? '');
        });

        // Preselecciona la serie configurada como "por defecto" para este objeto en la pantalla
        // "Numeración de documentos"; si no está entre las opciones (por ejemplo, quedó bloqueada
        // o eliminada), cae en la primera disponible -- ya no queda un placeholder vacío.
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

    function esSerieManualFactura() {
        const $sel = $('#selectSerieFactura');
        if ($sel.length === 0 || !$sel.val()) return true;
        return $sel.find('option:selected').data('manual') === 'S';
    }

    function actualizarNumDocSegunSerie() {
        const $numDoc = $('#NumDoc');
        if ($numDoc.length === 0) return;

        if (esSerieManualFactura()) {
            $numDoc.val('').prop('disabled', false).attr('placeholder', '');
        } else {
            const sigNumero = $('#selectSerieFactura').find('option:selected').data('sig-numero');
            $numDoc.val(sigNumero ?? '').prop('disabled', true).attr('placeholder', 'Se generará al guardar');
        }
    }

    $(document).on('change', '#selectSerieFactura', actualizarNumDocSegunSerie);

    $(document).on('click', '#btnGuardarFactura', async function () {
        const $boton = $(this);
        const esEdicion = $boton.data('edicion') === true || $boton.data('edicion') === 'true';
        const entry = $boton.data('entry');

        if (!esEdicion) {
            const serieSeleccionada = $('#selectSerieFactura').val();
            if (!serieSeleccionada) {
                App.mostrarError('Debes seleccionar una serie.');
                return;
            }
        }

        // Va antes de recolectar: puede reintentar la carga o preguntar al usuario (botón inactivo: sin doble guardado).
        $boton.prop('disabled', true);
        const direcciones = await App.direccionesDocumento.prepararGuardado();
        $boton.prop('disabled', false);
        if (!direcciones.continuar) return;

        // El número de documento (No. documento) no se solicita aquí para series no manuales: el
        // servidor lo calcula y avanza el consecutivo al registrar la factura (ver
        // FacturaDomain.InsertarAsync en la API), no antes. Para series Manual, el campo #NumDoc
        // está habilitado y su valor viaja normalmente en recolectarFormulario.
        const datos = App.recolectarFormulario('#formFactura');
        if (direcciones.direcciones) datos.Direcciones = direcciones.direcciones;
        // Texto vacío (no null): con las dos direcciones vacías la API respetaría el texto del socio anterior.
        if (direcciones.socioReemplazado) datos.Direccion = '';
        if (!esEdicion) {
            datos.Serie = $('#selectSerieFactura').val();
        }

        const totales = calcularTotalesDesdeLineas(esEdicionDetalle() ? lineasRemotas : lineasLocales);
        datos.TotalBruto = totales.totalBruto;
        datos.TotalDesc = totales.totalDesc;
        datos.TotalImp = totales.totalImp;
        datos.TotalDoc = totales.totalDoc;

        if (!esEdicion) {
            // El alta es atómica y asienta inventario: validar antes de postear para no disparar
            // un rollback profundo dentro de AsentarAsync con un error opaco.
            if (lineasLocales.length === 0) {
                App.mostrarError('Agrega al menos una línea al documento.');
                return;
            }

            const hayLineaSinAlmacen = lineasLocales.some(l => {
                const cantidad = Number(l.Cantidad ?? l.cantidad ?? 0);
                const almacen = l.CodAlmacen ?? l.codAlmacen;
                return cantidad > 0 && !almacen;
            });
            if (hayLineaSinAlmacen) {
                App.mostrarError('Todas las líneas con cantidad deben tener un almacén.');
                return;
            }

            // El vencimiento es editable al crear: misma regla que la API (no anterior a la fecha del documento), antes de enviar.
            const errorVencimiento = CondicionPagoDoc.validar();
            if (errorVencimiento) {
                App.mostrarError(errorVencimiento);
                return;
            }

            // Pago al facturar (opcional): se valida antes de crear la factura.
            const errorPago = FacturasPago.validar();
            if (errorPago) {
                App.mostrarError(errorPago);
                return;
            }

            datos.Lineas = lineasLocales.map(App.sinCamposInternos);
            // Lo que se cobra al facturar: el control de crédito lo descuenta del monto. Si el exceso se autoriza, el
            // reenvío lleva el mismo documento y el mismo PagoInmediato.
            datos.PagoInmediato = FacturasPago.pagoInmediato();

            // Guardar queda deshabilitado mientras dura la petición: un doble clic no debe crear dos documentos.
            $boton.prop('disabled', true);
            try {
                // Si la API rechaza por crédito (409) el diálogo ofrece, a quien puede, «Autorizar y guardar» (reenvía este mismo documento).
                const respuesta = await CreditoDoc.enviar(
                    autorizar => App.enviarJson('/Facturas/Crear', 'POST', { ...datos, AutorizarExcesoCredito: autorizar }),
                    { pagoInmediato: datos.PagoInmediato });
                if (respuesta === null) return;   // rechazo por crédito ya informado en el diálogo
                if (!respuesta.resultado) {
                    App.mostrarError(respuesta.mensaje);
                    return;
                }

                let mensaje;
                if (borradorCopia && respuesta.numDoc != null) {
                    mensaje = `Factura ${respuesta.numDoc} creada desde ${App.etiquetaOrigen(borradorCopia)}`;
                } else {
                    const sufijoNumDoc = respuesta.numDoc != null ? ` No. documento: ${respuesta.numDoc}.` : '';
                    mensaje = `Factura creada correctamente.${sufijoNumDoc}`;
                }
                // Pago al facturar (opcional): si falla, la factura ya existe y se avisa cómo reintentarlo.
                let pagoFallido = null;
                if (FacturasPago.activo()) {
                    const pago = await FacturasPago.registrar(respuesta.dato, datos);
                    if (pago.resultado) mensaje += ' Pago registrado.';
                    else pagoFallido = pago.mensaje || 'Error desconocido.';
                }

                bootstrap.Modal.getInstance(document.getElementById('modalFormulario')).hide();
                recargarTabla();
                if (pagoFallido) {
                    await Swal.fire({
                        icon: 'warning',
                        title: 'Factura creada, pago no registrado',
                        text: `${mensaje} El pago no se registró: ${pagoFallido} Puedes registrarlo con el botón "Registrar pago" de la factura.`
                    });
                } else {
                    await App.mostrarExito(mensaje);
                }
                return;
            } finally {
                $boton.prop('disabled', false);
            }
        }

        $boton.prop('disabled', true);
        try {
            const respuesta = await App.enviarJson(`/Facturas/Editar?entry=${entry}`, 'POST', datos);
            if (!respuesta.resultado) {
                App.mostrarError(respuesta.mensaje);
                return;
            }

            bootstrap.Modal.getInstance(document.getElementById('modalFormulario')).hide();
            App.mostrarExito('Factura actualizada correctamente.');
            recargarTabla();
        } finally {
            $boton.prop('disabled', false);
        }
    });

    // --- Detalle (grid anidado): en creación se administra localmente, en edición en vivo contra la API ---

    let lineasLocales = [];
    let lineasRemotas = [];
    let proximoIdLocal = 1;
    let borradorCopia = null;   // borrador de "Copiar a" cuando el formulario nace de otro documento
    let noLineaOriginalEnEdicion = null;
    let tasaImpuestoSeleccionado = 0;
    let buscadorArticuloCod, buscadorArticuloDesc, buscadorAlmacen, buscadorImpuesto, selectorUnidad;
    const lotesLinea = App.lotesDeLinea({
        modo: 'salida', aviso: true, tabla: '#tblDetalleFactura',
        campoAlmacen: '#detCodAlmacen', propiedadAlmacen: 'CodAlmacen',
        cantidadBase: () => selectorUnidad ? selectorUnidad.leer()._cantidadBase : 0,
        lineas: () => esEdicionDetalle() ? lineasRemotas : lineasLocales,
        activo: () => !esEdicionDetalle(),
        // La línea en captura viene de una entrega u orden de servicio: la mercancía (y sus lotes) ya salió allí.
        sinMovimiento: () => lineasLocales.some(l => l._id === noLineaOriginalEnEdicion && (l.BaseTipo === 5 || l.BaseTipo === 70))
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
        const v = $('#tblDetalleFactura').data('es-edicion');
        return v === true || v === 'true';
    }

    function inicializarDetalle() {
        lineasLocales = [];
        lineasRemotas = [];
        proximoIdLocal = 1;
        noLineaOriginalEnEdicion = null;

        listaPrecioSocio = null;
        const codSnActual = $('#CodigoSn').val();
        if (codSnActual) {
            App.obtenerListaDeSocio(codSnActual).then(n => { listaPrecioSocio = n; });
        }

        const $tabla = $('#tblDetalleFactura');
        if ($tabla.length === 0) return;

        buscadorArticuloCod = App.autocompletar({
            texto: $('#detArtCodTexto'), oculto: $('#detCodArticulo'),
            lista: $('#detArtCodResultados'), error: $('#detArtCodError'),
            endpoint: '/Facturas/BuscarArticulosPorCodigo',
            obtenerCodigo: a => a.codigo ?? a.Codigo,
            obtenerEtiqueta: a => `${a.codigo ?? a.Codigo} - ${a.nombre ?? a.Nombre}`,
            onSeleccion: a => aplicarArticuloSeleccionado(a, 'cod')
        });
        buscadorArticuloDesc = App.autocompletar({
            texto: $('#detArtDescTexto'), oculto: $('#detCodArticulo'),
            lista: $('#detArtDescResultados'), error: $('#detArtDescError'),
            endpoint: '/Facturas/BuscarArticulos',
            obtenerCodigo: a => a.codigo ?? a.Codigo,
            obtenerEtiqueta: a => `${a.nombre ?? a.Nombre} (${a.codigo ?? a.Codigo})`,
            onSeleccion: a => aplicarArticuloSeleccionado(a, 'desc')
        });

        buscadorAlmacen = App.autocompletar({
            texto: $('#detCodAlmacenTexto'), oculto: $('#detCodAlmacen'),
            lista: $('#detCodAlmacenResultados'), error: $('#detCodAlmacenError'),
            endpoint: '/Facturas/BuscarAlmacenes',
            parametros: () => ({ sucursal: App.sucursalDocumento.actual() }),
            obtenerCodigo: al => al.codigo ?? al.Codigo,
            obtenerEtiqueta: al => `${al.codigo ?? al.Codigo} - ${al.nombre ?? al.Nombre}`
        });

        buscadorImpuesto = App.autocompletar({
            texto: $('#detCodigoImpuestoTexto'), oculto: $('#detCodigoImpuesto'),
            lista: $('#detCodigoImpuestoResultados'), error: $('#detCodigoImpuestoError'),
            endpoint: '/Facturas/BuscarImpuestos',
            obtenerCodigo: i => i.codigo ?? i.Codigo,
            obtenerEtiqueta: i => `${i.nombre ?? i.Nombre} (${i.tasa ?? i.Tasa ?? 0}%)`,
            minCaracteres: 0,
            onSeleccion: i => {
                tasaImpuestoSeleccionado = i ? Number(i.tasa ?? i.Tasa ?? 0) : 0;
                recalcularLinea();
            }
        });

        selectorUnidad = App.unidadesLinea({
            select: $('#detUomEntry'),
            textoBase: $('#detCantidadBaseTexto'),
            inputCantidad: $('#detCantidad'),
            inputPrecio: $('#detPrecio'),
            onCambio: recalcularLinea
        });

        // "Copiar a": se cargan las líneas abiertas del documento origen y se bloquea la moneda.
        borradorCopia = esEdicionDetalle() ? null : App.leerBorrador();
        if (borradorCopia) {
            const copia = App.lineasDesdeBorrador(borradorCopia, proximoIdLocal);
            lineasLocales = copia.lineas;
            proximoIdLocal = copia.proximoId;
            $('#MonedaDoc').css('pointer-events', 'none').attr('tabindex', '-1');
        }

        if (esEdicionDetalle()) {
            cargarDetalleRemoto();
        } else {
            pintarDetalle();
        }
    }

    async function cargarDetalleRemoto() {
        const entry = $('#tblDetalleFactura').data('entry');
        const respuesta = await $.get('/Facturas/ObtenerDetalle', { entry });
        lineasRemotas = (respuesta.resultado && respuesta.dato) ? respuesta.dato : [];
        pintarDetalle();
    }

    function calcularTotalesDesdeLineas(lista) {
        let totalBruto = 0, totalDesc = 0, totalImp = 0, totalDoc = 0;
        lista.forEach(l => {
            const cantidad = Number(l.cantidad ?? l.Cantidad ?? 0);
            const precio = Number(l.precio ?? l.Precio ?? 0);
            const prctjeDesc = Number(l.prctjeDesc ?? l.PrctjeDesc ?? 0);
            const impuesto = Number(l.impuesto ?? l.Impuesto ?? 0);
            const bruto = cantidad * precio;
            const desc = bruto * (prctjeDesc / 100);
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

    // Al cambiar el socio en creación, ofrece recalcular los precios de las líneas ya cargadas.
    async function ofrecerRecalcularLineas() {
        if (esEdicionDetalle()) return;                 // en edición el encabezado es de solo lectura
        if (!lineasLocales.length || listaPrecioSocio == null) return;

        const ok = await Swal.fire({
            icon: 'question',
            title: '¿Actualizar precios?',
            text: 'Se recalcularán los precios de las líneas según la lista de precio del socio seleccionado.',
            showCancelButton: true,
            confirmButtonText: 'Actualizar',
            cancelButtonText: 'Mantener'
        }).then(r => r.isConfirmed);
        if (!ok) return;

        for (const l of lineasLocales) {
            const cod = l.codArticulo ?? l.CodArticulo ?? l.codigo ?? l.Codigo;
            const nuevoBase = await App.resolverPrecioLista(cod, listaPrecioSocio);
            if (nuevoBase == null) continue;
            const factorUom = Number(l._factorUom ?? l.factorUom ?? l.FactorUom ?? 1) || 1;
            const nuevo = Number((nuevoBase * factorUom).toFixed(2));
            // impuesto y total de línea escalan linealmente con el precio (mismo %desc, misma tasa)
            const viejo = Number(l.precio ?? l.Precio ?? 0);
            if (!viejo) continue;   // sin precio previo no se puede reescalar el impuesto en proporción
            const cant = Number(l.cantidad ?? l.Cantidad ?? 0);
            const pd = Number(l.prctjeDesc ?? l.PrctjeDesc ?? 0);
            const f = nuevo / viejo;
            const impNuevo = Number(((Number(l.impuesto ?? l.Impuesto ?? 0)) * f).toFixed(2));
            const bruto = cant * nuevo;
            const totalNuevo = Number((bruto - bruto * (pd / 100) + impNuevo).toFixed(2));
            l.precio = nuevo;          l.Precio = nuevo;
            l.impuesto = impNuevo;     l.Impuesto = impNuevo;
            l.totalLinea = totalNuevo; l.TotalLinea = totalNuevo;
        }
        pintarDetalle();
    }

    function pintarDetalle() {
        const $tbody = $('#tblDetalleFactura tbody');
        if ($tbody.length === 0) return;

        const lista = esEdicionDetalle() ? lineasRemotas : lineasLocales;

        const totales = calcularTotalesDesdeLineas(lista);
        $('#TotalBruto').val(totales.totalBruto);
        $('#TotalImp').val(totales.totalImp);
        $('#TotalDoc').val(totales.totalDoc);
        FacturasPago.actualizarTotal(totales.totalDoc);
        CreditoDoc.avisarTotal(totales.totalDoc, CreditoDoc.valorLineasBase(lista));

        if (lista.length === 0) {
            $tbody.html('<tr><td colspan="9" class="text-center text-muted">Sin líneas de detalle</td></tr>');
            return;
        }

        $tbody.html(lista.map((linea, indice) => {
            const noLinea = linea.noLinea ?? linea.NoLinea;
            const codArticulo = linea.codArticulo ?? linea.CodArticulo;
            const verArticulos = $('#tblDetalleFactura').data('ver-articulos') === true;
            const descripcion = linea.descripcion ?? linea.Descripcion;
            const cantidad = linea.cantidad ?? linea.Cantidad;
            const precio = linea.precio ?? linea.Precio;
            const prctjeDesc = linea.prctjeDesc ?? linea.PrctjeDesc;
            const impuesto = linea.impuesto ?? linea.Impuesto;
            const totalLinea = linea.totalLinea ?? linea.TotalLinea;
            const clave = esEdicionDetalle() ? noLinea : linea._id;
            // En edición el documento ya está asentado: las líneas son de solo lectura
            // (la API ignora cualquier cambio salvo Comentario/Cancelado), así que no se
            // pintan los botones de editar/eliminar por fila.
            const acciones = esEdicionDetalle() ? '' : `
                        <button type="button" class="btn btn-sm btn-outline-primary btn-editar-linea" data-clave="${clave}"><i class="fa-solid fa-pen"></i></button>
                        <button type="button" class="btn btn-sm btn-outline-danger btn-eliminar-linea" data-clave="${clave}"><i class="fa-solid fa-trash"></i></button>`;
            return `
                <tr>
                    <td>${verArticulos ? App.enlaceMaestroHtml('articulo', codArticulo) : ''}${codArticulo ?? ''}</td>
                    <td>${descripcion ?? ''}${linea._baseTexto ? `<div class="small text-muted">${linea._baseTexto}</div>` : ''}${lotesLinea.celda(linea, indice, esEdicionDetalle())}</td>
                    <td>${App.celdaUnidadLinea(linea)}</td>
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

    // Sincroniza las dos cajas de artículo sin re-disparar onSeleccion (establecer() lo haría).
    function setArticuloEnAmbasCajas(item) {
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

    // Coloca en #detPrecio el precio de lista del socio (o PrecioUnitario base) y carga las unidades del artículo.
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
        const r = await $.get('/Facturas/ObtenerAlmacenPorCodigo', { codigo: cod });
        buscadorAlmacen.establecer(r.resultado && r.dato ? r.dato : { codigo: cod, nombre: cod });
    }

    function limpiarPanelLinea() {
        $('#detNoLineaOriginal').val('');
        setArticuloEnAmbasCajas(null);
        if (selectorUnidad) selectorUnidad.limpiar();
        buscadorAlmacen.establecer(null);
        buscadorImpuesto.establecer(null);
        $('#detDescripcion').val('');
        $('#detCantidad').val('1');
        $('#detPrecio').val('');
        $('#detPrctjeDesc').val('0');
        $('#detImpuestoMonto').val('');
        $('#detTotalLinea').val('');
        noLineaOriginalEnEdicion = null;
        lotesLinea.alElegirArticulo(null);
    }

    /** Recalcula el monto de impuesto y el total de la línea con base en los campos actuales del panel. */
    function recalcularLinea() {
        const cantidad = Number($('#detCantidad').val()) || 0;
        const precio = Number($('#detPrecio').val()) || 0;
        const prctjeDesc = Number($('#detPrctjeDesc').val()) || 0;
        const tasa = tasaImpuestoSeleccionado || 0;

        const bruto = cantidad * precio;
        const desc = bruto * (prctjeDesc / 100);
        const subtotal = bruto - desc;
        const impuesto = subtotal * (tasa / 100);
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
        const clave = $(this).data('clave');
        const lista = esEdicionDetalle() ? lineasRemotas : lineasLocales;
        const linea = esEdicionDetalle()
            ? lista.find(l => (l.noLinea ?? l.NoLinea) === clave)
            : lista.find(l => l._id === clave);
        if (!linea) return;

        limpiarPanelLinea();
        noLineaOriginalEnEdicion = clave;

        const codArticulo = linea.codArticulo ?? linea.CodArticulo ?? '';
        const codAlmacen = linea.codAlmacen ?? linea.CodAlmacen ?? '';
        const codigoImpuesto = linea.codigoImpuesto ?? linea.CodigoImpuesto ?? '';

        $('#detNoLineaOriginal').val(clave);

        setArticuloEnAmbasCajas(codArticulo ? { codigo: codArticulo, nombre: linea.descripcion ?? linea.Descripcion ?? '' } : null);
        lotesLinea.cargarLinea(linea); // después de establecer el artículo y de fijar la línea en edición

        if (codAlmacen) {
            const respuestaAlmacen = await $.get('/Facturas/ObtenerAlmacenPorCodigo', { codigo: codAlmacen });
            buscadorAlmacen.establecer(respuestaAlmacen.resultado && respuestaAlmacen.dato ? respuestaAlmacen.dato : { codigo: codAlmacen, nombre: codAlmacen });
        } else {
            buscadorAlmacen.establecer(null);
        }

        if (codigoImpuesto) {
            const respuestaImpuesto = await $.get('/Facturas/ObtenerImpuestoPorCodigo', { codigo: codigoImpuesto });
            buscadorImpuesto.establecer(respuestaImpuesto.resultado && respuestaImpuesto.dato ? respuestaImpuesto.dato : { codigo: codigoImpuesto, nombre: codigoImpuesto, tasa: 0 });
        } else {
            buscadorImpuesto.establecer(null);
        }

        $('#detDescripcion').val(linea.descripcion ?? linea.Descripcion ?? '');
        $('#detCantidad').val(linea.cantidad ?? linea.Cantidad ?? 1);
        $('#detPrecio').val(linea.precio ?? linea.Precio ?? '');
        $('#detPrctjeDesc').val(linea.prctjeDesc ?? linea.PrctjeDesc ?? 0);

        if (selectorUnidad && codArticulo) {
            const factorLinea = Number(linea._factorUom ?? linea.factorUom ?? linea.FactorUom ?? 1) || 1;
            const precioLinea = Number(linea.precio ?? linea.Precio ?? 0);
            const esCopiada = (linea.BaseEntry ?? linea.baseEntry) != null;
            await selectorUnidad.cargarParaArticulo(codArticulo, {
                uomEntryInicial: linea.UomEntry ?? linea.uomEntry,
                precioUnitarioBase: factorLinea > 0 ? precioLinea / factorLinea : precioLinea,
                recalcularPrecio: false,
                bloqueado: esCopiada
            });
        }

        recalcularLinea();
        lotesLinea.refrescar();
        $('#panelLineaDetalle').removeClass('d-none');
    });

    $(document).on('click', '.btn-eliminar-linea', async function () {
        const clave = $(this).data('clave');

        const confirmado = await App.confirmarEliminar('Se eliminará la línea de detalle seleccionada.');
        if (!confirmado) return;

        if (esEdicionDetalle()) {
            const entry = $('#tblDetalleFactura').data('entry');
            const respuesta = await App.eliminar(`/Facturas/EliminarLinea?entry=${entry}&noLinea=${clave}`);
            if (!respuesta.resultado) {
                App.mostrarError(respuesta.mensaje);
                return;
            }
            App.mostrarExito('Línea eliminada correctamente.');
            cargarDetalleRemoto();
        } else {
            lineasLocales = lineasLocales.filter(l => l._id !== clave);
            pintarDetalle();
        }

        // Era la línea abierta en el panel: ya no existe, así que no se le pueden capturar lotes ni guardarla.
        if (noLineaOriginalEnEdicion === clave) {
            limpiarPanelLinea();
            $('#panelLineaDetalle').addClass('d-none');
        }
    });

    $(document).on('click', '#btnGuardarLinea', async function () {
        const datosForm = App.recolectarFormulario('#formLineaDetalle');
        datosForm.CodArticulo = $('#detCodArticulo').val() || null;
        datosForm.CodigoImpuesto = $('#detCodigoImpuesto').val() || null;
        if (selectorUnidad) Object.assign(datosForm, selectorUnidad.leer());

        if (!datosForm.CodArticulo) {
            App.mostrarError('Selecciona un artículo.');
            return;
        }

        if (esEdicionDetalle()) {
            const entry = $('#tblDetalleFactura').data('entry');
            const esEdicionLinea = noLineaOriginalEnEdicion !== null;
            const url = esEdicionLinea
                ? `/Facturas/EditarLinea?entry=${entry}&noLinea=${noLineaOriginalEnEdicion}`
                : '/Facturas/CrearLinea';
            const datos = { ...datosForm, Entry: entry };

            const respuesta = await App.enviarJson(url, 'POST', datos);
            if (!respuesta.resultado) {
                App.mostrarError(respuesta.mensaje);
                return;
            }

            App.mostrarExito(esEdicionLinea ? 'Línea actualizada correctamente.' : 'Línea agregada correctamente.');
            $('#panelLineaDetalle').addClass('d-none');
            cargarDetalleRemoto();
        } else {
            const errorLotes = lotesLinea.aplicar(datosForm);
            if (errorLotes) {
                App.mostrarError(errorLotes);
                return;
            }

            if (noLineaOriginalEnEdicion !== null) {
                const actual = lineasLocales.find(l => l._id === noLineaOriginalEnEdicion);
                if (actual && actual.BaseTipo != null && actual.BaseTipo > 0) {
                    // línea copiada de otro documento: el artículo no cambia y la cantidad no pasa de lo abierto
                    if (datosForm.CodArticulo !== actual.CodArticulo) {
                        App.mostrarError('El artículo de una línea copiada no se puede cambiar.');
                        return;
                    }
                    if (!(Number(datosForm.Cantidad) > 0)) {
                        App.mostrarError('La cantidad debe ser mayor que cero.');
                        return;
                    }
                    if (Number(datosForm.Cantidad) > actual._abierta) {
                        App.mostrarError(`La cantidad no puede superar la cantidad abierta (${actual._abierta}).`);
                        return;
                    }
                    const { Lotes, ...previa } = actual; // los lotes anteriores no se conservan: solo valen los de esta captura
                    lineasLocales = lineasLocales.map(l => l._id === actual._id ? { ...previa, ...datosForm, _id: actual._id } : l);
                } else {
                    lineasLocales = lineasLocales.map(l => l._id === noLineaOriginalEnEdicion ? { ...datosForm, _id: l._id } : l);
                }
            } else {
                lineasLocales.push({ ...datosForm, _id: proximoIdLocal++ });
            }

            $('#panelLineaDetalle').addClass('d-none');
            pintarDetalle();
        }
    });

    // "Copiar a": llega desde otro listado con ?baseTipo=&baseEntry= y abre el formulario precargado.
    App.abrirCopiaSiCorresponde(async (baseTipo, baseEntry) => {
        try {
            const html = await $.get('/Facturas/FormularioCrear', { baseTipo, baseEntry });
            abrirModal(html);
        } catch (xhr) {
            App.mostrarError((xhr && xhr.responseText) || 'No se pudo copiar el documento.');
        }
    });

    // Flecha desde el inicio: /Facturas?abrir=<entry> muestra ese documento.
    App.abrirDocumentoSiCorresponde(async entry => {
        try {
            abrirModal(await $.get('/Facturas/FormularioEditar', { entry }));
        } catch (xhr) {
            App.mostrarError((xhr && xhr.responseText) || 'No se pudo abrir el documento.');
        }
    });
});
