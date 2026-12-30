$(function () {
    const datosPermisosEl = document.getElementById('datosPermisosSalidasMercancia');
    const permisos = datosPermisosEl ? JSON.parse(datosPermisosEl.textContent) : { actualizar: true, eliminar: true };
    const tabla = $('#tblSalidasMercancia').DataTable({
        ajax: { url: '/SalidasMercancia/ObtenerTodos', dataSrc: App.dataSrcTabla },
        columns: [
            { data: 'numDoc' },
            { data: 'referencia', render: d => d || '' },
            { data: 'fechaDoc', render: d => d ? new Date(d).toLocaleDateString() : '' },
            {
                data: 'estadoDoc',
                // La cancelación pone Cancelado='S' + EstadoInv='C' pero deja EstadoDoc='A'
                // (semántica de DocStatus de SAP), así que el estado se decide primero por Cancelado.
                render: (d, t, row) => (row && row.cancelado === 'S')
                    ? '<span class="badge text-bg-danger">Cancelado</span>'
                    : (d === 'C' ? '<span class="badge text-bg-secondary">Cancelado</span>' : '<span class="badge text-bg-success">Abierto</span>')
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
        new bootstrap.Modal('#modalFormulario').show();
        inicializarSerieSalidaMercancia();
        inicializarDetalle();
    }

    $('#btnNuevo').on('click', async function () {
        const html = await $.get('/SalidasMercancia/FormularioCrear');
        abrirModal(html);
    });

    $('#tblSalidasMercancia').on('click', '.btn-editar', async function () {
        const entry = $(this).data('entry');
        const html = await $.get('/SalidasMercancia/FormularioEditar', { entry });
        abrirModal(html);
    });

    $('#tblSalidasMercancia').on('click', '.btn-eliminar', async function () {
        const entry = $(this).data('entry');
        const confirmado = await App.confirmarEliminar(`Se eliminará la salida de mercancía #${entry}.`);
        if (!confirmado) return;

        const respuesta = await App.eliminar(`/SalidasMercancia/Eliminar?entry=${entry}`);
        if (!respuesta.resultado) {
            App.mostrarError(respuesta.mensaje);
            return;
        }
        App.mostrarExito('Salida de mercancía eliminada correctamente.');
        recargarTabla();
    });

    $(document).on('click', '#btnCancelarDocSalidaMercancia', async function () {
        const entry = $(this).data('entry');
        const confirmado = await App.confirmarEliminar('Se cancelará este documento y se revertirá el inventario que descontó. Esta acción no se puede deshacer.');
        if (!confirmado) return;

        const $btn = $(this).prop('disabled', true);
        try {
            const respuesta = await App.enviarJson(`/SalidasMercancia/Editar?entry=${entry}`, 'POST', { Cancelado: 'S' });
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

    function inicializarSerieSalidaMercancia() {
        const $sel = $('#selectSerieSalidaMercancia');
        if ($sel.length === 0) return;

        const datosEl = document.getElementById('datosSeriesSalidaMercancia');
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

    function esSerieManualSalidaMercancia() {
        const $sel = $('#selectSerieSalidaMercancia');
        if ($sel.length === 0 || !$sel.val()) return true;
        return $sel.find('option:selected').data('manual') === 'S';
    }

    function actualizarNumDocSegunSerie() {
        const $numDoc = $('#NumDoc');
        if ($numDoc.length === 0) return;

        if (esSerieManualSalidaMercancia()) {
            $numDoc.val('').prop('disabled', false).attr('placeholder', '');
        } else {
            const sigNumero = $('#selectSerieSalidaMercancia').find('option:selected').data('sig-numero');
            $numDoc.val(sigNumero ?? '').prop('disabled', true).attr('placeholder', 'Se generará al guardar');
        }
    }

    $(document).on('change', '#selectSerieSalidaMercancia', actualizarNumDocSegunSerie);

    $(document).on('click', '#btnGuardarSalidaMercancia', async function () {
        const $boton = $(this);
        const esEdicion = $boton.data('edicion') === true || $boton.data('edicion') === 'true';
        const entry = $boton.data('entry');

        if (!esEdicion) {
            const serieSeleccionada = $('#selectSerieSalidaMercancia').val();
            if (!serieSeleccionada) {
                App.mostrarError('Debes seleccionar una serie.');
                return;
            }
        }

        // El número de documento (No. documento) no se solicita aquí para series no manuales: el
        // servidor lo calcula y avanza el consecutivo al registrar la salida de mercancía, no
        // antes. Para series Manual, el campo #NumDoc está habilitado y su valor viaja normalmente
        // en recolectarFormulario.
        const datos = App.recolectarFormulario('#formSalidaMercancia');
        if (!esEdicion) {
            datos.Serie = $('#selectSerieSalidaMercancia').val();
        }

        const totales = calcularTotalesDesdeLineas(esEdicionDetalle() ? lineasRemotas : lineasLocales);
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

            datos.Lineas = lineasLocales.map(App.sinCamposInternos);

            const respuesta = await App.enviarJson('/SalidasMercancia/Crear', 'POST', datos);
            if (!respuesta.resultado) {
                App.mostrarError(respuesta.mensaje);
                return;
            }

            const sufijoNumDoc = respuesta.numDoc != null ? ` No. documento: ${respuesta.numDoc}.` : '';
            await App.mostrarExito(`Salida de mercancía creada correctamente.${sufijoNumDoc}`);
            bootstrap.Modal.getInstance(document.getElementById('modalFormulario')).hide();
            recargarTabla();
            return;
        }

        const respuesta = await App.enviarJson(`/SalidasMercancia/Editar?entry=${entry}`, 'POST', datos);
        if (!respuesta.resultado) {
            App.mostrarError(respuesta.mensaje);
            return;
        }

        bootstrap.Modal.getInstance(document.getElementById('modalFormulario')).hide();
        App.mostrarExito('Salida de mercancía actualizada correctamente.');
        recargarTabla();
    });

    // --- Detalle (grid anidado): en creación se administra localmente; en edición es de solo lectura ---

    let lineasLocales = [];
    let lineasRemotas = [];
    let proximoIdLocal = 1;
    let noLineaOriginalEnEdicion = null;
    let buscadorArticuloCod, buscadorArticuloDesc, buscadorAlmacen, selectorUnidad;
    let sincronizandoArticulo = false;
    const esc = v => $('<div>').text(v ?? '').html();
    const lotesLinea = App.lotesDeLinea({
        modo: 'salida', tabla: '#tblDetalleSalidaMercancia',
        campoAlmacen: '#detCodAlmacen', propiedadAlmacen: 'CodAlmacen',
        cantidadBase: () => selectorUnidad ? selectorUnidad.leer()._cantidadBase : 0,
        lineas: () => esEdicionDetalle() ? lineasRemotas : lineasLocales
    });

    // Sucursal del documento: al cambiarla (no en el primer aviso) el almacén de la línea en edición puede quedar ajeno y se limpia.
    let sucursalLinea = null;
    $(document).on('sucursal-documento:cambio', (e, datos) => {
        const codigo = (datos && datos.codigo) || '';
        const cambio = sucursalLinea !== null && sucursalLinea !== codigo;
        sucursalLinea = codigo;
        if (cambio && buscadorAlmacen) buscadorAlmacen.establecer(null);
    });

    function esEdicionDetalle() {
        const v = $('#tblDetalleSalidaMercancia').data('es-edicion');
        return v === true || v === 'true';
    }

    // Código y descripción son dos buscadores del mismo artículo: al elegir en uno se refleja en el otro.
    async function aplicarArticuloSeleccionado(a, origen) {
        if (sincronizandoArticulo) return; // corta la recursión de establecer()
        sincronizandoArticulo = true;
        try {
            $('#detCodArticulo').val(a ? (a.codigo ?? a.Codigo) : '').trigger('change');
            if (origen !== 'cod') buscadorArticuloCod.establecer(a || null);
            if (origen !== 'desc') buscadorArticuloDesc.establecer(a || null);
        } finally {
            sincronizandoArticulo = false;
        }
        lotesLinea.alElegirArticulo(a);
        if (!a) { if (selectorUnidad) selectorUnidad.limpiar(); return; }
        $('#detDescripcion').val(a.nombre ?? a.Nombre ?? '');
        // En la salida el costo lo determina siempre el servidor (costo promedio móvil):
        // este campo es de solo lectura y sirve solo como referencia visual. Se muestra el
        // costo promedio del artículo cuando el buscador lo trae; si no, queda en 0. El
        // valor NO afecta al asiento -- el servidor ignora cualquier CostoUnitario posteado.
        $('#detCostoUnitario').val(a.costoPromedio ?? a.CostoPromedio ?? 0);
        // No se escribe el <input> del buscador de Almacén directamente -- hay que pasar
        // por buscadorAlmacen.establecer() para que su estado interno ("resuelto") quede
        // consistente.
        const almacenDefecto = a.almacenDefecto ?? a.AlmacenDefecto ?? '';
        if (almacenDefecto) {
            const respuestaAlmacen = await $.get('/SalidasMercancia/ObtenerAlmacenPorCodigo', { codigo: almacenDefecto });
            buscadorAlmacen.establecer(respuestaAlmacen.resultado && respuestaAlmacen.dato ? respuestaAlmacen.dato : { codigo: almacenDefecto, nombre: almacenDefecto });
        } else {
            buscadorAlmacen.establecer(null);
        }
        recalcularLinea();
    }

    function inicializarDetalle() {
        lineasLocales = [];
        lineasRemotas = [];
        proximoIdLocal = 1;
        noLineaOriginalEnEdicion = null;

        const $tabla = $('#tblDetalleSalidaMercancia');
        if ($tabla.length === 0) return;

        buscadorArticuloCod = App.autocompletar({
            texto: $('#detArtCodTexto'), oculto: $('#detCodArticulo'),
            lista: $('#detArtCodResultados'), error: $('#detArtCodError'),
            endpoint: '/SalidasMercancia/BuscarArticulosPorCodigo',
            obtenerCodigo: a => a.codigo ?? a.Codigo,
            obtenerEtiqueta: a => `${a.codigo ?? a.Codigo} - ${a.nombre ?? a.Nombre}`,
            onSeleccion: a => aplicarArticuloSeleccionado(a, 'cod')
        });
        buscadorArticuloDesc = App.autocompletar({
            texto: $('#detArtDescTexto'), oculto: $('#detCodArticulo'),
            lista: $('#detArtDescResultados'), error: $('#detArtDescError'),
            endpoint: '/SalidasMercancia/BuscarArticulos',
            obtenerCodigo: a => a.codigo ?? a.Codigo,
            obtenerEtiqueta: a => `${a.nombre ?? a.Nombre} (${a.codigo ?? a.Codigo})`,
            onSeleccion: a => aplicarArticuloSeleccionado(a, 'desc')
        });

        buscadorAlmacen = App.autocompletar({
            texto: $('#detCodAlmacenTexto'), oculto: $('#detCodAlmacen'),
            lista: $('#detCodAlmacenResultados'), error: $('#detCodAlmacenError'),
            endpoint: '/SalidasMercancia/BuscarAlmacenes',
            parametros: () => ({ sucursal: App.sucursalDocumento.actual() }),
            obtenerCodigo: al => al.codigo ?? al.Codigo,
            obtenerEtiqueta: al => `${al.codigo ?? al.Codigo} - ${al.nombre ?? al.Nombre}`
        });

        selectorUnidad = App.unidadesLinea({
            select: $('#detUomEntry'),
            textoBase: $('#detCantidadBaseTexto'),
            inputCantidad: $('#detCantidad'),
            inputPrecio: $('#detCostoUnitario'),
            onCambio: recalcularLinea
        });

        if (esEdicionDetalle()) {
            cargarDetalleRemoto();
        } else {
            pintarDetalle();
        }
    }

    async function cargarDetalleRemoto() {
        const entry = $('#tblDetalleSalidaMercancia').data('entry');
        const respuesta = await $.get('/SalidasMercancia/ObtenerDetalle', { entry });
        lineasRemotas = (respuesta.resultado && respuesta.dato) ? respuesta.dato : [];
        pintarDetalle();
    }

    function calcularTotalesDesdeLineas(lista) {
        let totalDoc = 0;
        lista.forEach(l => {
            const cantidad = Number(l.cantidad ?? l.Cantidad ?? 0);
            const costo = Number(l.costoUnitario ?? l.CostoUnitario ?? 0);
            totalDoc += cantidad * costo;
        });
        return { totalDoc: totalDoc.toFixed(2) };
    }

    function pintarDetalle() {
        const $tbody = $('#tblDetalleSalidaMercancia tbody');
        if ($tbody.length === 0) return;

        const lista = esEdicionDetalle() ? lineasRemotas : lineasLocales;

        const totales = calcularTotalesDesdeLineas(lista);
        $('#TotalDoc').val(totales.totalDoc);

        if (lista.length === 0) {
            $tbody.html('<tr><td colspan="7" class="text-center text-muted">Sin líneas de detalle</td></tr>');
            return;
        }

        const verArticulos = $('#tblDetalleSalidaMercancia').data('ver-articulos') === true;
        $tbody.html(lista.map((linea, indice) => {
            const codArticulo = linea.codArticulo ?? linea.CodArticulo;
            const descripcion = linea.descripcion ?? linea.Descripcion;
            const cantidad = linea.cantidad ?? linea.Cantidad;
            const costoUnitario = linea.costoUnitario ?? linea.CostoUnitario;
            const cant = Number(cantidad ?? 0);
            const costo = Number(costoUnitario ?? 0);
            const totalLinea = linea.totalLinea ?? linea.TotalLinea ?? (cant * costo);
            const clave = esEdicionDetalle() ? (linea.noLinea ?? linea.NoLinea) : linea._id;
            // En edición el documento ya está asentado: las líneas son de solo lectura
            // (la API ignora cualquier cambio salvo Comentario/Cancelado), así que no se
            // pintan los botones de editar/eliminar por fila.
            const acciones = esEdicionDetalle() ? '' : `
                        <button type="button" class="btn btn-sm btn-outline-primary btn-editar-linea" data-clave="${clave}"><i class="fa-solid fa-pen"></i></button>
                        <button type="button" class="btn btn-sm btn-outline-danger btn-eliminar-linea" data-clave="${clave}"><i class="fa-solid fa-trash"></i></button>`;
            return `
                <tr>
                    <td>${verArticulos ? App.enlaceMaestroHtml('articulo', codArticulo) : ''}${esc(codArticulo)}</td>
                    <td>${esc(descripcion)}${lotesLinea.celda(linea, indice, esEdicionDetalle())}</td>
                    <td>${App.celdaUnidadLinea(linea)}</td>
                    <td>${cantidad ?? ''}</td>
                    <td>${costoUnitario != null ? Number(costoUnitario).toFixed(2) : ''}</td>
                    <td>${totalLinea != null ? Number(totalLinea).toFixed(2) : ''}</td>
                    <td class="text-end">${acciones}</td>
                </tr>
            `;
        }).join(''));
    }

    function limpiarPanelLinea() {
        $('#detNoLineaOriginal').val('');
        buscadorArticuloCod.establecer(null);
        if (selectorUnidad) selectorUnidad.limpiar();
        buscadorAlmacen.establecer(null);
        $('#detDescripcion').val('');
        $('#detCantidad').val('1');
        $('#detCostoUnitario').val('');
        $('#detTotalLinea').val('');
        noLineaOriginalEnEdicion = null;
    }

    /** Recalcula el total de la línea: Cantidad x Costo unitario (informativo). */
    function recalcularLinea() {
        const cantidad = Number($('#detCantidad').val()) || 0;
        const costo = Number($('#detCostoUnitario').val()) || 0;
        $('#detTotalLinea').val((cantidad * costo).toFixed(2));
    }

    $(document).on('input change', '#detCantidad, #detCostoUnitario', recalcularLinea);

    $(document).on('click', '#btnNuevaLinea', function () {
        limpiarPanelLinea();
        $('#panelLineaDetalle').removeClass('d-none');
    });

    $(document).on('click', '#btnCancelarLinea', function () {
        $('#panelLineaDetalle').addClass('d-none');
    });

    $(document).on('click', '.btn-editar-linea', async function () {
        const clave = $(this).data('clave');
        const linea = lineasLocales.find(l => l._id === clave);
        if (!linea) return;

        limpiarPanelLinea();
        noLineaOriginalEnEdicion = clave;
        $('#detNoLineaOriginal').val(clave);

        const codArticulo = linea.CodArticulo ?? linea.codArticulo ?? '';
        buscadorArticuloCod.establecer(codArticulo ? { codigo: codArticulo, nombre: linea.Descripcion ?? linea.descripcion ?? '' } : null);
        lotesLinea.cargarLinea(linea); // después de establecer el artículo, que los borra

        const codAlmacen = linea.CodAlmacen ?? linea.codAlmacen ?? '';
        if (codAlmacen) {
            $.get('/SalidasMercancia/ObtenerAlmacenPorCodigo', { codigo: codAlmacen }).then(respuestaAlmacen => {
                buscadorAlmacen.establecer(respuestaAlmacen.resultado && respuestaAlmacen.dato ? respuestaAlmacen.dato : { codigo: codAlmacen, nombre: codAlmacen });
            });
        } else {
            buscadorAlmacen.establecer(null);
        }

        $('#detDescripcion').val(linea.Descripcion ?? linea.descripcion ?? '');
        $('#detCantidad').val(linea.Cantidad ?? linea.cantidad ?? 1);
        $('#detCostoUnitario').val(linea.CostoUnitario ?? linea.costoUnitario ?? '');

        if (selectorUnidad && codArticulo) {
            const factorLinea = Number(linea._factorUom ?? linea.factorUom ?? linea.FactorUom ?? 1) || 1;
            const costoLinea = Number(linea.CostoUnitario ?? linea.costoUnitario ?? 0);
            await selectorUnidad.cargarParaArticulo(codArticulo, {
                uomEntryInicial: linea.UomEntry ?? linea.uomEntry,
                precioUnitarioBase: factorLinea > 0 ? costoLinea / factorLinea : costoLinea,
                recalcularPrecio: false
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

        lineasLocales = lineasLocales.filter(l => l._id !== clave);
        pintarDetalle();
    });

    $(document).on('click', '#btnGuardarLinea', function () {
        const datosForm = App.recolectarFormulario('#formLineaDetalle');
        datosForm.CodArticulo = $('#detCodArticulo').val() || null;
        if (selectorUnidad) Object.assign(datosForm, selectorUnidad.leer());

        if (!datosForm.CodArticulo) {
            App.mostrarError('Selecciona un artículo.');
            return;
        }

        const errorLotes = lotesLinea.aplicar(datosForm);
        if (errorLotes) {
            App.mostrarError(errorLotes);
            return;
        }

        if (noLineaOriginalEnEdicion !== null) {
            lineasLocales = lineasLocales.map(l => l._id === noLineaOriginalEnEdicion ? { ...datosForm, _id: l._id } : l);
        } else {
            lineasLocales.push({ ...datosForm, _id: proximoIdLocal++ });
        }

        $('#panelLineaDetalle').addClass('d-none');
        pintarDetalle();
    });
});
