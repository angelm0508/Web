$(function () {
    const permisosEl = document.getElementById('datosPermisosTransferencias');
    const permisos = permisosEl ? JSON.parse(permisosEl.textContent) : { actualizar: false };
    const esc = v => $('<div>').text(v ?? '').html();
    const codigoDe = a => a.codigo ?? a.Codigo;
    const etiquetaAlmacen = (codigo, nombre) => nombre ? `${codigo} - ${nombre}` : (codigo ?? '');

    const tabla = $('#tblTransferencias').DataTable({
        ajax: { url: '/TransferenciasStock/ObtenerTodos', dataSrc: App.dataSrcTabla },
        columns: [
            { data: 'numDoc' },
            { data: 'nombreSerie', render: d => esc(d) },
            { data: 'fechaDoc', render: d => d ? new Date(d).toLocaleDateString() : '' },
            { data: null, render: (d, t, f) => esc(etiquetaAlmacen(f.codAlmacenOrigen, f.nombreAlmacenOrigen)) },
            { data: null, render: (d, t, f) => esc(etiquetaAlmacen(f.codAlmacenDestino, f.nombreAlmacenDestino)) },
            { data: 'nombreSucursal', render: d => esc(d) },
            {
                data: 'cancelado',
                render: d => d === 'S'
                    ? '<span class="badge text-bg-danger">Cancelado</span>'
                    : '<span class="badge text-bg-success">Abierto</span>'
            },
            {
                data: 'entry', orderable: false, className: 'text-end',
                render: entry => `<button class="btn btn-sm btn-outline-primary btn-editar" data-entry="${entry}" title="Abrir"><i class="fa-solid ${permisos.actualizar ? 'fa-pen' : 'fa-eye'}"></i></button>`
            }
        ],
        order: [[0, 'desc']],
        dom: App.domTablaFija,
        language: App.datatableEsEs
    });

    const recargarTabla = () => tabla.ajax.reload(null, false);

    let lineas = [];
    let proximoId = 1;
    let claveEnEdicion = null;
    let encabezado = { origen: '', destino: '' };
    let pedidoDisponible = 0;
    let sincronizandoArticulo = false;
    let buscadorOrigen, buscadorDestino, buscadorArtCod, buscadorArtDesc, buscadorLineaOrigen, buscadorLineaDestino, selectorUnidad;

    const esEdicion = () => String($('#tblDetalleTransferencia').data('es-edicion')) === 'true';

    // Los lotes salen del almacén de origen de la línea; el servidor mete los mismos en el destino.
    const lotesLinea = App.lotesDeLinea({
        modo: 'salida', tabla: '#tblDetalleTransferencia',
        campoAlmacen: '#detOrigen', propiedadAlmacen: 'CodAlmacenOrigen',
        cantidadBase: () => selectorUnidad ? selectorUnidad.leer()._cantidadBase : 0,
        lineas: () => lineas
    });

    function abrirModal(html) {
        $('#contenidoModal').html(html);
        $('#modalFormulario').off('.autocompletar');
        new bootstrap.Modal('#modalFormulario').show();
        lineas = [];
        proximoId = 1;
        claveEnEdicion = null;
        encabezado = { origen: '', destino: '' };
        inicializarSucursal();
        inicializarSerie();
        inicializarBuscadores();
        if (esEdicion()) cargarDetalle();
        else pintarDetalle();
    }

    $('#btnNuevo').on('click', async function () {
        abrirModal(await $.get('/TransferenciasStock/FormularioCrear'));
    });

    $('#tblTransferencias').on('click', '.btn-editar', async function () {
        abrirModal(await $.get('/TransferenciasStock/FormularioEditar', { entry: $(this).data('entry') }));
    });

    // La sucursal (la del almacén de origen) solo se muestra si hay más de una activa.
    async function inicializarSucursal() {
        const respuesta = await $.get('/Sucursales/Selector');
        const varias = respuesta && respuesta.resultado && (respuesta.dato || []).length > 1;
        $('#grupoTrsSucursal').toggleClass('d-none', !varias);
    }

    // --- Serie ---

    function inicializarSerie() {
        const $sel = $('#selectSerieTransferencia');
        if ($sel.length === 0) return;
        const series = JSON.parse(document.getElementById('datosSeriesTransferencia').textContent) || [];
        $sel.empty();
        series.forEach(s => $sel.append($('<option>').val(s.serie).text(s.nombreSerie)
            .attr('data-manual', s.manual).attr('data-sig-numero', s.sigNumero ?? '')));
        const defecto = String($sel.data('serie-defecto') ?? '');
        if (defecto && $sel.find(`option[value="${defecto}"]`).length > 0) $sel.val(defecto);
        else $sel.prop('selectedIndex', 0);
        aplicarSerie();
    }

    function aplicarSerie() {
        const $opcion = $('#selectSerieTransferencia option:selected');
        const $numero = $('#NumDoc');
        if ($opcion.attr('data-manual') === 'S') {
            $numero.val('').prop('disabled', false).attr('placeholder', '');
        } else {
            $numero.val($opcion.attr('data-sig-numero') ?? '').prop('disabled', true).attr('placeholder', 'Se generará al guardar');
        }
    }

    $(document).on('change', '#selectSerieTransferencia', aplicarSerie);

    // --- Buscadores ---

    function buscadorAlmacen(prefijo, onSeleccion) {
        return App.autocompletar({
            texto: $(`#${prefijo}Texto`), oculto: $(`#${prefijo}`),
            lista: $(`#${prefijo}Resultados`), error: $(`#${prefijo}Error`),
            endpoint: '/TransferenciasStock/BuscarAlmacenes',
            obtenerCodigo: codigoDe,
            obtenerEtiqueta: a => etiquetaAlmacen(codigoDe(a), a.nombre ?? a.Nombre),
            onSeleccion
        });
    }

    // Al cambiar un almacén del encabezado se actualizan las líneas que usaban el anterior; las cambiadas a mano se quedan.
    function alElegirEncabezado(campo, propiedad, almacen) {
        if (!almacen) return;
        const nuevo = codigoDe(almacen);
        const anterior = encabezado[campo];
        if (anterior && anterior !== nuevo) {
            lineas = lineas.map(l => {
                if (l[propiedad] !== anterior) return l;
                const cambiada = { ...l, [propiedad]: nuevo };
                // Los lotes elegidos eran del origen anterior: la línea vuelve al reparto automático.
                if (campo === 'origen') delete cambiada.Lotes;
                return cambiada;
            });
            // La línea abierta en el panel también: al guardarla no debe volver al almacén anterior.
            const [oculto, buscador] = campo === 'origen' ? ['#detOrigen', buscadorLineaOrigen] : ['#detDestino', buscadorLineaDestino];
            if ($(oculto).val() === anterior) buscador.establecer(almacen);
        }
        encabezado[campo] = nuevo;
        pintarDetalle();
    }

    // establecer() vuelve a disparar onSeleccion: la bandera corta la recursión entre las cajas de código y descripción
    // (mismo patrón que facturas.js). cargarParaArticulo descarta las cargas viejas, así que quien edita una línea puede
    // volver a llamarlo después con su unidad inicial.
    function alElegirArticulo(articulo, origen) {
        if (sincronizandoArticulo) return;
        sincronizandoArticulo = true;
        try {
            if (origen !== 'cod') buscadorArtCod.establecer(articulo || null);
            if (origen !== 'desc') buscadorArtDesc.establecer(articulo || null);
        } finally {
            sincronizandoArticulo = false;
        }
        $('#detCodArticulo').val(articulo ? codigoDe(articulo) : '').trigger('change');
        lotesLinea.alElegirArticulo(articulo);
        $('#detDescripcion').val(articulo ? (articulo.nombre ?? articulo.Nombre ?? '') : '');
        if (articulo) selectorUnidad.cargarParaArticulo(codigoDe(articulo));
        else selectorUnidad.limpiar();
        mostrarDisponible();
    }

    async function mostrarDisponible() {
        const articulo = $('#detCodArticulo').val();
        const almacen = $('#detOrigen').val();
        const pedido = ++pedidoDisponible;
        $('#detDisponible').text('');
        if (!articulo || !almacen) return;
        const respuesta = await $.get('/TransferenciasStock/Disponible', { articulo, almacen });
        if (pedido !== pedidoDisponible || !respuesta.resultado) return;
        $('#detDisponible').text(`Disponible en origen: ${Number(respuesta.dato)} (unidad base)`);
    }

    function inicializarBuscadores() {
        if ($('#trsOrigenTexto').length === 0) return;

        buscadorOrigen = buscadorAlmacen('trsOrigen', a => {
            $('#trsSucursal').val(a ? (a.nombreSucursal ?? a.codSucursal ?? '') : '');
            alElegirEncabezado('origen', 'CodAlmacenOrigen', a);
        });
        buscadorDestino = buscadorAlmacen('trsDestino', a => alElegirEncabezado('destino', 'CodAlmacenDestino', a));
        buscadorLineaOrigen = buscadorAlmacen('detOrigen', () => mostrarDisponible());
        buscadorLineaDestino = buscadorAlmacen('detDestino');

        buscadorArtCod = App.autocompletar({
            texto: $('#detArtCodTexto'), oculto: $('#detCodArticulo'),
            lista: $('#detArtCodResultados'), error: $('#detArtCodError'),
            endpoint: '/TransferenciasStock/BuscarArticulosPorCodigo',
            obtenerCodigo: codigoDe,
            obtenerEtiqueta: a => `${codigoDe(a)} - ${a.nombre ?? a.Nombre}`,
            onSeleccion: a => alElegirArticulo(a, 'cod')
        });
        buscadorArtDesc = App.autocompletar({
            texto: $('#detArtDescTexto'), oculto: $('#detCodArticulo'),
            lista: $('#detArtDescResultados'), error: $('#detArtDescError'),
            endpoint: '/TransferenciasStock/BuscarArticulos',
            obtenerCodigo: codigoDe,
            obtenerEtiqueta: a => `${a.nombre ?? a.Nombre} (${codigoDe(a)})`,
            onSeleccion: a => alElegirArticulo(a, 'desc')
        });

        selectorUnidad = App.unidadesLinea({
            select: $('#detUomEntry'),
            textoBase: $('#detCantidadBaseTexto'),
            inputCantidad: $('#detCantidad')
        });
    }

    // --- Detalle ---

    async function cargarDetalle() {
        const respuesta = await $.get('/TransferenciasStock/ObtenerDetalle', { entry: $('#tblDetalleTransferencia').data('entry') });
        lineas = (respuesta.resultado && respuesta.dato) ? respuesta.dato.map(l => ({
            CodArticulo: l.codArticulo, Descripcion: l.descripcion, Cantidad: l.cantidad, UomEntry: l.uomEntry,
            CodAlmacenOrigen: l.codAlmacenOrigen, CodAlmacenDestino: l.codAlmacenDestino,
            Lotes: l.lotes,
            _uomCodigo: l.uomCodigo, _factorUom: l.factorUom, _cantidadBase: l.cantidadBase
        })) : [];
        pintarDetalle();
    }

    function pintarDetalle() {
        const $tbody = $('#tblDetalleTransferencia tbody');
        if ($tbody.length === 0) return;
        if (lineas.length === 0) {
            $tbody.html('<tr><td colspan="7" class="text-center text-muted">Sin líneas de detalle</td></tr>');
            return;
        }
        const verArticulos = $('#tblDetalleTransferencia').data('ver-articulos') === true;
        $tbody.html(lineas.map((l, indice) => {
            const acciones = esEdicion() ? '' : `
                <button type="button" class="btn btn-sm btn-outline-primary btn-editar-linea" data-clave="${l._id}"><i class="fa-solid fa-pen"></i></button>
                <button type="button" class="btn btn-sm btn-outline-danger btn-eliminar-linea" data-clave="${l._id}"><i class="fa-solid fa-trash"></i></button>`;
            return `<tr>
                <td>${verArticulos ? App.enlaceMaestroHtml('articulo', l.CodArticulo) : ''}${esc(l.CodArticulo)}</td>
                <td>${esc(l.Descripcion)}${lotesLinea.celda(l, indice, esEdicion())}</td>
                <td>${App.celdaUnidadLinea(l)}</td>
                <td>${esc(l.Cantidad)}</td>
                <td>${esc(l.CodAlmacenOrigen)}</td>
                <td>${esc(l.CodAlmacenDestino)}</td>
                <td class="text-end">${acciones}</td>
            </tr>`;
        }).join(''));
    }

    function limpiarPanel() {
        claveEnEdicion = null;
        buscadorArtCod.establecer(null); // limpia también la descripción, la unidad y el oculto
        $('#detCantidad').val('1');
        $('#detDisponible').text('');
        buscadorLineaOrigen.establecer(encabezado.origen ? { codigo: encabezado.origen } : null);
        buscadorLineaDestino.establecer(encabezado.destino ? { codigo: encabezado.destino } : null);
    }

    $(document).on('click', '#btnNuevaLinea', function () {
        limpiarPanel();
        $('#panelLineaDetalle').removeClass('d-none');
    });

    $(document).on('click', '#btnCancelarLinea', () => $('#panelLineaDetalle').addClass('d-none'));

    $(document).on('click', '#tblDetalleTransferencia .btn-editar-linea', async function () {
        const linea = lineas.find(l => l._id === $(this).data('clave'));
        if (!linea) return;
        limpiarPanel();
        claveEnEdicion = linea._id;
        buscadorArtCod.establecer({ codigo: linea.CodArticulo, nombre: linea.Descripcion ?? '' });
        lotesLinea.cargarLinea(linea); // después de establecer el artículo, que los borra
        buscadorLineaOrigen.establecer({ codigo: linea.CodAlmacenOrigen });
        buscadorLineaDestino.establecer({ codigo: linea.CodAlmacenDestino });
        $('#detCantidad').val(linea.Cantidad);
        await selectorUnidad.cargarParaArticulo(linea.CodArticulo, { uomEntryInicial: linea.UomEntry });
        $('#detDescripcion').val(linea.Descripcion ?? '');
        lotesLinea.refrescar();
        mostrarDisponible();
        $('#panelLineaDetalle').removeClass('d-none');
    });

    $(document).on('click', '#tblDetalleTransferencia .btn-eliminar-linea', async function () {
        const clave = $(this).data('clave');
        if (!await App.confirmarEliminar('Se eliminará la línea de detalle seleccionada.')) return;
        lineas = lineas.filter(l => l._id !== clave);
        if (clave === claveEnEdicion) {
            claveEnEdicion = null;
            $('#panelLineaDetalle').addClass('d-none');
        }
        pintarDetalle();
    });

    $(document).on('click', '#btnGuardarLinea', function () {
        const linea = {
            CodArticulo: $('#detCodArticulo').val() || null,
            Descripcion: $('#detDescripcion').val() || null,
            Cantidad: Number($('#detCantidad').val()),
            CodAlmacenOrigen: $('#detOrigen').val() || null,
            CodAlmacenDestino: $('#detDestino').val() || null,
            ...selectorUnidad.leer()
        };
        if (!linea.CodArticulo) return App.mostrarError('Selecciona un artículo.');
        if (!linea.CodAlmacenOrigen || !linea.CodAlmacenDestino) return App.mostrarError('Selecciona el almacén de origen y el de destino.');
        if (linea.CodAlmacenOrigen === linea.CodAlmacenDestino) return App.mostrarError('El almacén de origen y el de destino deben ser distintos.');
        if (!(linea.Cantidad > 0)) return App.mostrarError('La cantidad debe ser mayor que cero.');
        const errorLotes = lotesLinea.aplicar(linea);
        if (errorLotes) return App.mostrarError(errorLotes);

        if (claveEnEdicion !== null) lineas = lineas.map(l => l._id === claveEnEdicion ? { ...linea, _id: l._id } : l);
        else lineas.push({ ...linea, _id: proximoId++ });

        $('#panelLineaDetalle').addClass('d-none');
        pintarDetalle();
    });

    // --- Guardar y cancelar ---

    const cerrarModal = () => bootstrap.Modal.getInstance(document.getElementById('modalFormulario')).hide();

    $(document).on('click', '#btnGuardarTransferencia', async function () {
        const $boton = $(this);
        const edicion = String($boton.data('edicion')) === 'true';
        const datos = App.recolectarFormulario('#formTransferencia');

        if (!edicion) {
            datos.Serie = $('#selectSerieTransferencia').val();
            if (!datos.Serie) return App.mostrarError('Debes seleccionar una serie.');
            if (!datos.CodAlmacenOrigen || !datos.CodAlmacenDestino) return App.mostrarError('Elige el almacén de origen y el de destino.');
            if (lineas.length === 0) return App.mostrarError('Agrega al menos una línea al documento.');
            datos.Lineas = lineas.map(App.sinCamposInternos);
        }

        $boton.prop('disabled', true);
        try {
            const respuesta = edicion
                ? await App.enviarJson(`/TransferenciasStock/Editar?entry=${$boton.data('entry')}`, 'POST', { Comentario: datos.Comentario })
                : await App.enviarJson('/TransferenciasStock/Crear', 'POST', datos);
            if (!respuesta.resultado) {
                App.mostrarError(respuesta.mensaje);
                return;
            }
            cerrarModal();
            App.mostrarExito(edicion
                ? 'Transferencia de stock actualizada correctamente.'
                : `Transferencia de stock creada correctamente.${respuesta.numDoc != null ? ` No. documento: ${respuesta.numDoc}.` : ''}`);
            recargarTabla();
        } finally {
            $boton.prop('disabled', false);
        }
    });

    $(document).on('click', '#btnCancelarDocTransferencia', async function () {
        const entry = $(this).data('entry');
        if (!await App.confirmarEliminar('Se cancelará este documento y la mercancía volverá al almacén de origen. Esta acción no se puede deshacer.')) return;

        const $boton = $(this).prop('disabled', true);
        try {
            const respuesta = await App.enviarJson(`/TransferenciasStock/Editar?entry=${entry}`, 'POST', { Cancelado: 'S' });
            if (!respuesta.resultado) {
                App.mostrarError(respuesta.mensaje);
                return;
            }
            cerrarModal();
            App.mostrarExito('Documento cancelado. La mercancía volvió al almacén de origen.');
            recargarTabla();
        } finally {
            $boton.prop('disabled', false);
        }
    });
});
