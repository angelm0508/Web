$(function () {
    const datosPermisosEl = document.getElementById('datosPermisosPedidosCompra');
    const permisos = datosPermisosEl ? JSON.parse(datosPermisosEl.textContent) : { actualizar: true, eliminar: true, copiarA: {} };
    const destinosCopia = [
        permisos.copiarA && permisos.copiarA.entrega && { nombre: 'Entrega de compra', url: '/EntregasCompra' },
        permisos.copiarA && permisos.copiarA.factura && { nombre: 'Factura de compra', url: '/FacturasCompra' }
    ].filter(Boolean);
    const tabla = $('#tblPedidosCompra').DataTable({
        ajax: { url: '/PedidosCompra/ObtenerTodos', dataSrc: App.dataSrcTabla },
        columns: [
            { data: 'numDoc' },
            { data: 'nombreSn', render: (d, t, row) => d || row.codigoSn || '' },
            { data: 'fechaDoc', render: d => d ? new Date(d).toLocaleDateString() : '' },
            { data: 'estadoDoc', render: d => d === 'C' ? '<span class="badge text-bg-secondary">Cancelado</span>' : '<span class="badge text-bg-success">Abierto</span>' },
            { data: 'totalDoc', render: d => d != null ? Number(d).toFixed(2) : '' },
            {
                data: 'entry', orderable: false, className: 'text-end',
                render: (entry, t, row) => `
                    ${!row || row.estadoDoc === 'C' || row.cancelado === 'S' ? '' : App.botonCopiarA(11, entry, destinosCopia)}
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
        inicializarSeriePedidoCompra();
        inicializarBuscadorSocio();
        inicializarDetalle();
    }

    function inicializarBuscadorSocio() {
        if ($('#CodigoSnTexto').length === 0) return;
        App.autocompletar({
            texto: $('#CodigoSnTexto'),
            oculto: $('#CodigoSn'),
            lista: $('#CodigoSnResultados'),
            error: $('#CodigoSnError'),
            endpoint: '/PedidosCompra/BuscarSocios',
            obtenerCodigo: s => s.codigo ?? s.Codigo,
            obtenerEtiqueta: s => `${s.codigo ?? s.Codigo} - ${s.nombre ?? s.Nombre}`,
            onSeleccion: async s => {
                $('#NombreSn').val(s ? (s.nombre ?? s.Nombre) : '');
                App.direccionesDocumento.cambiarSocio(s ? (s.codigo ?? s.Codigo) : ''); // sin await: el resto no espera
                // NIT del socio: sugerido al elegirlo; el usuario puede cambiarlo al crear (queda fijo al editar: el campo es de solo lectura).
                if (!$('#Nit').prop('readonly')) $('#Nit').val(s ? (s.nit ?? s.Nit ?? '') : '');
                const nueva = s ? (s.numLstPrecio ?? s.NumLstPrecio ?? null) : null;
                if (nueva === listaPrecioSocio) return;
                listaPrecioSocio = nueva;
                await ofrecerRecalcularLineas();
            }
        });
    }

    $('#btnNuevo').on('click', async function () {
        const html = await $.get('/PedidosCompra/FormularioCrear');
        abrirModal(html);
    });

    $('#tblPedidosCompra').on('click', '.btn-editar', async function () {
        const entry = $(this).data('entry');
        const html = await $.get('/PedidosCompra/FormularioEditar', { entry });
        abrirModal(html);
    });

    $('#tblPedidosCompra').on('click', '.btn-eliminar', async function () {
        const entry = $(this).data('entry');
        const confirmado = await App.confirmarEliminar(`Se eliminará el pedido de compra #${entry}.`);
        if (!confirmado) return;

        const respuesta = await App.eliminar(`/PedidosCompra/Eliminar?entry=${entry}`);
        if (!respuesta.resultado) {
            App.mostrarError(respuesta.mensaje);
            return;
        }
        App.mostrarExito('Pedido de compra eliminado correctamente.');
        recargarTabla();
    });

    // --- Serie de numeración para generar el número de documento (solo aplica al crear) ---

    function inicializarSeriePedidoCompra() {
        const $sel = $('#selectSeriePedidoCompra');
        if ($sel.length === 0) return;

        const datosEl = document.getElementById('datosSeriesPedidoCompra');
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

    function esSerieManualPedidoCompra() {
        const $sel = $('#selectSeriePedidoCompra');
        if ($sel.length === 0 || !$sel.val()) return true;
        return $sel.find('option:selected').data('manual') === 'S';
    }

    function actualizarNumDocSegunSerie() {
        const $numDoc = $('#NumDoc');
        if ($numDoc.length === 0) return;

        if (esSerieManualPedidoCompra()) {
            $numDoc.val('').prop('disabled', false).attr('placeholder', '');
        } else {
            const sigNumero = $('#selectSeriePedidoCompra').find('option:selected').data('sig-numero');
            $numDoc.val(sigNumero ?? '').prop('disabled', true).attr('placeholder', 'Se generará al guardar');
        }
    }

    $(document).on('change', '#selectSeriePedidoCompra', actualizarNumDocSegunSerie);

    $(document).on('click', '#btnGuardarPedidoCompra', async function () {
        const $boton = $(this);
        const esEdicion = $boton.data('edicion') === true || $boton.data('edicion') === 'true';
        const entry = $boton.data('entry');

        if (!esEdicion) {
            const serieSeleccionada = $('#selectSeriePedidoCompra').val();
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
        // servidor lo calcula y avanza el consecutivo al registrar el pedido de compra (ver
        // PedidoCompraDomain.InsertarAsync en la API), no antes. Para series Manual, el campo #NumDoc
        // está habilitado y su valor viaja normalmente en recolectarFormulario.
        const datos = App.recolectarFormulario('#formPedidoCompra');
        if (direcciones.direcciones) datos.Direcciones = direcciones.direcciones;
        // Texto vacío (no null): con las dos direcciones vacías la API respetaría el texto del socio anterior.
        if (direcciones.socioReemplazado) datos.Direccion = '';
        if (!esEdicion) {
            datos.Serie = $('#selectSeriePedidoCompra').val();
        }

        const totales = calcularTotalesDesdeLineas(esEdicionDetalle() ? lineasRemotas : lineasLocales);
        datos.TotalBruto = totales.totalBruto;
        datos.TotalDesc = totales.totalDesc;
        datos.TotalImp = totales.totalImp;
        datos.TotalDoc = totales.totalDoc;

        if (!esEdicion) {
            const respuestaCabecera = await App.enviarJson('/PedidosCompra/Crear', 'POST', datos);
            if (!respuestaCabecera.resultado) {
                App.mostrarError(respuestaCabecera.mensaje);
                return;
            }

            const entryCreado = respuestaCabecera.dato;

            if (respuestaCabecera.numDoc != null) {
                $('#NumDoc').val(respuestaCabecera.numDoc).prop('disabled', false);
            }

            let exitosas = 0;
            let fallidas = 0;

            for (const linea of lineasLocales) {
                const lineaSinId = App.sinCamposInternos(linea);
                const respuestaLinea = await App.enviarJson('/PedidosCompra/CrearLinea', 'POST', {
                    ...lineaSinId,
                    Entry: entryCreado
                });

                if (respuestaLinea.resultado) {
                    exitosas++;
                } else {
                    fallidas++;
                    App.mostrarError(respuestaLinea.mensaje);
                }
            }

            const sufijoNumDoc = respuestaCabecera.numDoc != null ? ` No. documento: ${respuestaCabecera.numDoc}.` : '';
            if (fallidas > 0) {
                await App.mostrarExito(`Pedido de compra creado correctamente. Líneas guardadas: ${exitosas} de ${exitosas + fallidas}.${sufijoNumDoc}`);
            } else {
                await App.mostrarExito(`Pedido de compra creado correctamente.${sufijoNumDoc}`);
            }
            bootstrap.Modal.getInstance(document.getElementById('modalFormulario')).hide();
            recargarTabla();
            return;
        }

        const respuesta = await App.enviarJson(`/PedidosCompra/Editar?entry=${entry}`, 'POST', datos);
        if (!respuesta.resultado) {
            App.mostrarError(respuesta.mensaje);
            return;
        }

        bootstrap.Modal.getInstance(document.getElementById('modalFormulario')).hide();
        App.mostrarExito('Pedido de compra actualizado correctamente.');
        recargarTabla();
    });

    // --- Detalle (grid anidado): en creación se administra localmente, en edición en vivo contra la API ---

    let lineasLocales = [];
    let lineasRemotas = [];
    let proximoIdLocal = 1;
    let noLineaOriginalEnEdicion = null;
    let tasaImpuestoSeleccionado = 0;
    let buscadorArticuloCod, buscadorArticuloDesc, buscadorAlmacen, buscadorImpuesto, selectorUnidad;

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
        const v = $('#tblDetallePedidoCompra').data('es-edicion');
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

        const $tabla = $('#tblDetallePedidoCompra');
        if ($tabla.length === 0) return;

        buscadorArticuloCod = App.autocompletar({
            texto: $('#detArtCodTexto'), oculto: $('#detCodArticulo'),
            lista: $('#detArtCodResultados'), error: $('#detArtCodError'),
            endpoint: '/PedidosCompra/BuscarArticulosPorCodigo',
            obtenerCodigo: a => a.codigo ?? a.Codigo,
            obtenerEtiqueta: a => `${a.codigo ?? a.Codigo} - ${a.nombre ?? a.Nombre}`,
            onSeleccion: a => aplicarArticuloSeleccionado(a, 'cod')
        });
        buscadorArticuloDesc = App.autocompletar({
            texto: $('#detArtDescTexto'), oculto: $('#detCodArticulo'),
            lista: $('#detArtDescResultados'), error: $('#detArtDescError'),
            endpoint: '/PedidosCompra/BuscarArticulos',
            obtenerCodigo: a => a.codigo ?? a.Codigo,
            obtenerEtiqueta: a => `${a.nombre ?? a.Nombre} (${a.codigo ?? a.Codigo})`,
            onSeleccion: a => aplicarArticuloSeleccionado(a, 'desc')
        });

        buscadorAlmacen = App.autocompletar({
            texto: $('#detCodAlmacenTexto'), oculto: $('#detCodAlmacen'),
            lista: $('#detCodAlmacenResultados'), error: $('#detCodAlmacenError'),
            endpoint: '/PedidosCompra/BuscarAlmacenes',
            parametros: () => ({ sucursal: App.sucursalDocumento.actual() }),
            obtenerCodigo: al => al.codigo ?? al.Codigo,
            obtenerEtiqueta: al => `${al.codigo ?? al.Codigo} - ${al.nombre ?? al.Nombre}`
        });

        buscadorImpuesto = App.autocompletar({
            texto: $('#detCodigoImpuestoTexto'), oculto: $('#detCodigoImpuesto'),
            lista: $('#detCodigoImpuestoResultados'), error: $('#detCodigoImpuestoError'),
            endpoint: '/PedidosCompra/BuscarImpuestos',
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

        if (esEdicionDetalle()) {
            cargarDetalleRemoto();
        } else {
            pintarDetalle();
        }
    }

    async function cargarDetalleRemoto() {
        const entry = $('#tblDetallePedidoCompra').data('entry');
        const respuesta = await $.get('/PedidosCompra/ObtenerDetalle', { entry });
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
            const nuevoBase = await App.resolverPrecioLista(cod, listaPrecioSocio, true);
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
        const $tbody = $('#tblDetallePedidoCompra tbody');
        if ($tbody.length === 0) return;

        const lista = esEdicionDetalle() ? lineasRemotas : lineasLocales;

        const totales = calcularTotalesDesdeLineas(lista);
        $('#TotalBruto').val(totales.totalBruto);
        $('#TotalImp').val(totales.totalImp);
        $('#TotalDoc').val(totales.totalDoc);

        if (lista.length === 0) {
            $tbody.html('<tr><td colspan="9" class="text-center text-muted">Sin líneas de detalle</td></tr>');
            return;
        }

        $tbody.html(lista.map(linea => {
            const noLinea = linea.noLinea ?? linea.NoLinea;
            const codArticulo = linea.codArticulo ?? linea.CodArticulo;
            const verArticulos = $('#tblDetallePedidoCompra').data('ver-articulos') === true;
            const descripcion = linea.descripcion ?? linea.Descripcion;
            const cantidad = linea.cantidad ?? linea.Cantidad;
            const precio = linea.precio ?? linea.Precio;
            const prctjeDesc = linea.prctjeDesc ?? linea.PrctjeDesc;
            const impuesto = linea.impuesto ?? linea.Impuesto;
            const totalLinea = linea.totalLinea ?? linea.TotalLinea;
            const clave = esEdicionDetalle() ? noLinea : linea._id;
            return `
                <tr>
                    <td>${verArticulos ? App.enlaceMaestroHtml('articulo', codArticulo) : ''}${codArticulo ?? ''}</td>
                    <td>${descripcion ?? ''}</td>
                    <td>${App.celdaUnidadLinea(linea)}</td>
                    <td>${cantidad ?? ''}</td>
                    <td>${precio != null ? Number(precio).toFixed(2) : ''}</td>
                    <td>${prctjeDesc ?? 0}</td>
                    <td>${impuesto != null ? Number(impuesto).toFixed(2) : '0.00'}</td>
                    <td>${totalLinea != null ? Number(totalLinea).toFixed(2) : ''}</td>
                    <td class="text-end">
                        ${!esEdicionDetalle() || permisos.actualizar ? `<button type="button" class="btn btn-sm btn-outline-primary btn-editar-linea" data-clave="${clave}"><i class="fa-solid fa-pen"></i></button>` : ''}
                        ${!esEdicionDetalle() || permisos.eliminar ? `<button type="button" class="btn btn-sm btn-outline-danger btn-eliminar-linea" data-clave="${clave}"><i class="fa-solid fa-trash"></i></button>` : ''}
                    </td>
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
        if (!a) { buscadorAlmacen.establecer(null); if (selectorUnidad) selectorUnidad.limpiar(); return; }
        $('#detDescripcion').val(a.nombre ?? a.Nombre ?? '');
        aplicarPrecioDeArticulo(a);
        aplicarAlmacenDefectoDeArticulo(a);
        recalcularLinea();
    }

    // Coloca en #detPrecio el precio de lista del socio, o el precio de compra del artículo si no hay lista.
    async function aplicarPrecioDeArticulo(a) {
        const base = a.precioCompra ?? a.PrecioCompra ?? 0;
        const codArt = a.codigo ?? a.Codigo;
        const pLista = await App.resolverPrecioLista(codArt, listaPrecioSocio, true);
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
        const r = await $.get('/PedidosCompra/ObtenerAlmacenPorCodigo', { codigo: cod });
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

        if (codAlmacen) {
            const respuestaAlmacen = await $.get('/PedidosCompra/ObtenerAlmacenPorCodigo', { codigo: codAlmacen });
            buscadorAlmacen.establecer(respuestaAlmacen.resultado && respuestaAlmacen.dato ? respuestaAlmacen.dato : { codigo: codAlmacen, nombre: codAlmacen });
        } else {
            buscadorAlmacen.establecer(null);
        }

        if (codigoImpuesto) {
            const respuestaImpuesto = await $.get('/PedidosCompra/ObtenerImpuestoPorCodigo', { codigo: codigoImpuesto });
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
        $('#panelLineaDetalle').removeClass('d-none');
    });

    $(document).on('click', '.btn-eliminar-linea', async function () {
        const clave = $(this).data('clave');

        const confirmado = await App.confirmarEliminar('Se eliminará la línea de detalle seleccionada.');
        if (!confirmado) return;

        if (esEdicionDetalle()) {
            const entry = $('#tblDetallePedidoCompra').data('entry');
            const respuesta = await App.eliminar(`/PedidosCompra/EliminarLinea?entry=${entry}&noLinea=${clave}`);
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
            const entry = $('#tblDetallePedidoCompra').data('entry');
            const esEdicionLinea = noLineaOriginalEnEdicion !== null;
            const url = esEdicionLinea
                ? `/PedidosCompra/EditarLinea?entry=${entry}&noLinea=${noLineaOriginalEnEdicion}`
                : '/PedidosCompra/CrearLinea';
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
            if (noLineaOriginalEnEdicion !== null) {
                lineasLocales = lineasLocales.map(l => l._id === noLineaOriginalEnEdicion ? { ...datosForm, _id: l._id } : l);
            } else {
                lineasLocales.push({ ...datosForm, _id: proximoIdLocal++ });
            }

            $('#panelLineaDetalle').addClass('d-none');
            pintarDetalle();
        }
    });
});
