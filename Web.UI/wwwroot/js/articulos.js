$(function () {
    const datosPermisosEl = document.getElementById('datosPermisosArticulos');
    const permisos = datosPermisosEl ? JSON.parse(datosPermisosEl.textContent) : { actualizar: true, eliminar: true };
    const tabla = $('#tblArticulos').DataTable({
        ajax: { url: '/Articulos/ObtenerTodos', dataSrc: App.dataSrcTabla },
        columns: [
            { data: 'codigo' },
            { data: 'nombre' },
            { data: 'articuloInventario', render: d => d === 'N' ? '<span class="badge text-bg-info">Servicio</span>' : 'Artículo' },
            { data: 'precioUnitario', render: d => d != null ? Number(d).toFixed(2) : '' },
            { data: 'precioCompra', render: d => d != null ? Number(d).toFixed(2) : '' },
            { data: 'cantDisponible', render: d => d != null ? Number(d).toFixed(2) : '' },
            { data: 'activo', render: d => d === 'S' ? '<span class="badge text-bg-success">Sí</span>' : '<span class="badge text-bg-secondary">No</span>' },
            {
                data: 'codigo', orderable: false, className: 'text-end',
                render: codigo => `
                    ${permisos.actualizar ? `<button class="btn btn-sm btn-outline-primary btn-editar" data-codigo="${codigo}"><i class="fa-solid fa-pen"></i></button>` : ''}
                    ${permisos.eliminar ? `<button class="btn btn-sm btn-outline-danger btn-eliminar" data-codigo="${codigo}"><i class="fa-solid fa-trash"></i></button>` : ''}
                `
            }
        ],
        language: App.datatableEsEs,
        dom: App.domTablaFija
    });

    function recargarTabla() { tabla.ajax.reload(null, false); }

    // «Mostrar en el POS»: la casilla no lleva "name" (una casilla sin marcar no viaja y una marcada viaja como "on");
    // el valor sale siempre como "S"/"N", y el código de barras viaja en su campo (vacío = null) con el valor actual.
    function aplicarCamposPos(datos, selectorForm) {
        const $casilla = $(selectorForm).find('#MostrarEnPosCheck');
        if ($casilla.length > 0) datos.MostrarEnPos = $casilla.is(':checked') ? 'S' : 'N';
        // «Manejar por lote»: mismo esquema (casilla sin "name" y valor "S"/"N"); si la casilla falta, no se toca el valor.
        const $lote = $(selectorForm).find('#GestLoteCheck');
        if ($lote.length > 0) datos.GestLote = $lote.is(':checked') ? 'S' : 'N';
        return datos;
    }

    // «Manejar por lote»: el hidden #GestLote lleva "S"/"N". Solo aplica a artículos de inventario: con un servicio
    // la casilla se desmarca y se deshabilita. (La API además exige existencias en cero para activarla o quitarla.)
    $(document).on('change', '#GestLoteCheck', function () {
        $('#GestLote').val(this.checked ? 'S' : 'N');
    });

    function aplicarGestLote() {
        const $tipo = $('#ArticuloInventario');
        const $check = $('#GestLoteCheck');
        if ($tipo.length === 0 || $check.length === 0) return;
        if ($tipo.val() !== 'S') {
            $check.prop('checked', false).prop('disabled', true);
            $('#GestLote').val('N');
        } else {
            $check.prop('disabled', false);
        }
    }
    $(document).on('change', '#ArticuloInventario', aplicarGestLote);
    $('#modalFormulario').on('shown.bs.modal.gestLote', aplicarGestLote);
    aplicarGestLote();

    let buscadorAlmacenDefecto = null;

    function abrirModal(html, codigo) {
        $('#contenidoModal').html(html);
        $('#modalFormulario').off('.autocompletar'); // limpia los listeners de la apertura anterior antes de que el buscador registre los suyos
        new bootstrap.Modal('#modalFormulario').show();
        inicializarBuscadorAlmacenDefecto();
        ArticuloAlmacenes.cargar('#inventarioAlmacenes', codigo); // sección "Datos de inventario"
    }

    $('#tblArticulos').on('click', '.btn-editar', async function () {
        const codigo = $(this).data('codigo');
        const html = await $.get('/Articulos/FormularioEditar', { codigo });
        abrirModal(html, codigo);
    });

    // Enlace desde los documentos (flecha del artículo): /Articulos?abrir=<código> abre ese artículo.
    const codigoAbrir = new URLSearchParams(window.location.search).get('abrir');
    if (codigoAbrir) {
        history.replaceState(null, '', window.location.pathname);
        $.get('/Articulos/FormularioEditar', { codigo: codigoAbrir })
            .done(html => abrirModal(html, codigoAbrir))
            .fail(() => App.mostrarError('No se encontró el artículo o no tienes permiso para editarlo.'));
    }

    $('#tblArticulos').on('click', '.btn-eliminar', async function () {
        const codigo = $(this).data('codigo');
        const confirmado = await App.confirmarEliminar(`Se eliminará el artículo "${codigo}".`);
        if (!confirmado) return;

        const respuesta = await App.eliminar(`/Articulos/Eliminar?codigo=${encodeURIComponent(codigo)}`);
        if (!respuesta.resultado) {
            App.mostrarError(respuesta.mensaje);
            return;
        }
        App.mostrarExito('Artículo eliminado correctamente.');
        recargarTabla();
    });

    // El formulario de edición tiene pestañas (General, Precios, Inventario): si un error quedó en una pestaña oculta, se abre esa.
    function mostrarPestanaConError() {
        const $panel = $('#formArticulo .tab-pane').has('.is-invalid').first();
        if ($panel.length === 0 || $panel.hasClass('active')) return;
        const boton = document.querySelector(`#pestanasArticulo [data-bs-target='#${$panel.attr('id')}']`);
        if (boton) bootstrap.Tab.getOrCreateInstance(boton).show();
    }

    $(document).on('click', '#btnGuardarArticulo', async function () {
        const codigo = $(this).data('codigo');
        const datos = aplicarCamposPos(App.recolectarFormulario('#formArticulo'), '#formArticulo');

        // Primero se validan las filas de inventario por almacén: si hay errores no se guarda nada.
        if (!ArticuloAlmacenes.validar()) {
            mostrarPestanaConError(); // las filas con errores están en la pestaña Inventario, que puede estar oculta
            App.mostrarError('Revisa los datos de inventario por almacén: hay filas con errores.');
            return;
        }

        const $boton = $(this).prop('disabled', true);
        try {
            const respuesta = await App.enviarJson(`/Articulos/Editar?codigo=${encodeURIComponent(codigo)}`, 'POST', datos);

            console.log(`Respuesta: ${respuesta.mensaje}`);

            if (!respuesta.resultado) {
                App.mostrarError(respuesta.mensaje);
                return;
            }

            // El artículo ya quedó guardado; ahora la configuración por almacén (se omite si no hay nada que guardar).
            const respuestaAlmacenes = await ArticuloAlmacenes.guardar(codigo);
            if (!respuestaAlmacenes.resultado) {
                // No se cierra el modal ni se deshace el artículo: el usuario corrige y vuelve a guardar.
                recargarTabla();
                window.Auditoria?.refrescar($('#contenidoModal')); // el artículo sí cambió y el pie sigue a la vista
                App.mostrarError(`El artículo se guardó, pero no se pudo guardar el inventario por almacén: ${respuestaAlmacenes.mensaje}`);
                return;
            }

            bootstrap.Modal.getInstance(document.getElementById('modalFormulario')).hide();
            App.mostrarExito('Artículo actualizado correctamente.');
            recargarTabla();
        } finally {
            $boton.prop('disabled', false);
        }
    });

    // --- Serie de numeración para generar el código del artículo (solo en la página "Nuevo") ---

    function inicializarSerieArticulo() {
        const $sel = $('#selectSerieArticulo');
        if ($sel.length === 0) return;

        const datosEl = document.getElementById('datosSeriesArticulo');
        const series = datosEl ? (JSON.parse(datosEl.textContent) || []) : [];

        $sel.html('');
        let serieManual = null;
        series.forEach(s => {
            const serie = s.serie ?? s.Serie;
            const nombre = s.nombreSerie ?? s.NombreSerie;
            const manual = s.manual ?? s.Manual;
            if (manual === 'S' && serieManual === null) serieManual = serie;
            $sel.append(`<option value="${serie}" data-manual="${manual}">${nombre}</option>`);
        });

        // Se preselecciona la serie por defecto configurada en la numeración de Artículos; si no hay (o ya no
        // existe en la lista), "Manual" para no obligar a elegir en cada alta.
        const serieDefecto = String($sel.attr('data-serie-defecto') ?? '');
        if (serieDefecto !== '' && $sel.find('option').toArray().some(o => o.value === serieDefecto)) {
            $sel.val(serieDefecto);
        } else if (serieManual !== null) {
            $sel.val(serieManual);
        }

        actualizarCodigoSegunSerieArticulo();
    }

    function esSerieManualArticulo() {
        const $sel = $('#selectSerieArticulo');
        if ($sel.length === 0 || !$sel.val()) return true;
        return $sel.find('option:selected').data('manual') === 'S';
    }

    let peticionCodigoSerie = 0;

    /**
     * Serie manual: el usuario escribe el código. Otra serie: se muestra (solo lectura) el código que le tocaría
     * según la configuración de la serie, como en SAP B1. Es una vista previa: el consecutivo avanza al guardar
     * y el código definitivo lo asigna la API en ese momento (el campo deshabilitado no se envía).
     */
    function actualizarCodigoSegunSerieArticulo() {
        const $codigo = $('#Codigo');
        if ($codigo.length === 0) return;
        const idPeticion = ++peticionCodigoSerie;

        if (esSerieManualArticulo()) {
            if ($codigo.prop('disabled')) $codigo.val('');   // venía de una vista previa: no dejar ese código; un código escrito a mano se respeta
            $codigo.prop('disabled', false).attr('placeholder', '');
            return;
        }

        $codigo.val('').prop('disabled', true).attr('placeholder', 'Calculando...');
        $.get('/Articulos/CodigoSiguiente', { serie: $('#selectSerieArticulo').val() })
            .done(function (respuesta) {
                if (idPeticion !== peticionCodigoSerie) return;   // ya eligió otra serie
                if (respuesta && respuesta.resultado && respuesta.dato) {
                    $codigo.val(respuesta.dato);
                } else {
                    // Serie bloqueada, agotada o sin número siguiente: se explica y se deja que el guardado lo valide.
                    $codigo.attr('placeholder', respuesta && respuesta.mensaje ? respuesta.mensaje : 'Se generará al guardar');
                }
            })
            .fail(function () {
                if (idPeticion !== peticionCodigoSerie) return;
                $codigo.attr('placeholder', 'Se generará al guardar');
            });
    }

    $(document).on('change', '#selectSerieArticulo', actualizarCodigoSegunSerieArticulo);

    // --- Buscador con autocompletado para "Almacén por defecto" (modal de edición y página "Nuevo") ---

    function inicializarBuscadorAlmacenDefecto() {
        if ($('#almacenDefectoTexto').length === 0) return;
        buscadorAlmacenDefecto = App.autocompletar({
            texto: $('#almacenDefectoTexto'),
            oculto: $('#AlmacenDefecto'),
            lista: $('#almacenDefectoResultados'),
            error: $('#almacenDefectoError'),
            endpoint: '/Articulos/BuscarAlmacenes',
            obtenerCodigo: a => a.codigo ?? a.Codigo,
            obtenerEtiqueta: a => `${a.codigo ?? a.Codigo} - ${a.nombre ?? a.Nombre}`,
            minCaracteres: 0, // al enfocar el campo vacío se sugieren los almacenes sin tener que escribir
            requerido: false
        });
        // En edición, el hidden ya trae el código: resolverlo para mostrar "código - nombre".
        const codActual = $('#AlmacenDefecto').val();
        if (codActual) {
            $.get('/Articulos/ObtenerAlmacenPorCodigo', { codigo: codActual }).then(r => {
                buscadorAlmacenDefecto.establecer(r.resultado && r.dato ? r.dato : { codigo: codActual, nombre: codActual });
            });
        }
    }

    inicializarSerieArticulo();
    inicializarBuscadorAlmacenDefecto();

    // --- Checklist "Recomendado completar" de la página de creación ---

    function actualizarChecklistArticulo() {
        const $lista = $('#listaChecklistArticulo');
        if ($lista.length === 0) return;

        $lista.find('[data-check]').each(function () {
            const campo = $(this).data('check');
            const tieneValor = !!$(`#${campo}`).val();
            $(this).find('i')
                .toggleClass('fa-regular fa-circle text-muted', !tieneValor)
                .toggleClass('fa-solid fa-circle-check text-success', tieneValor);
        });
    }

    $(document).on('input change', '#Nombre, #CodigoGrupo, #PrecioUnitario, #AlmacenDefecto', actualizarChecklistArticulo);
    actualizarChecklistArticulo();

    // --- Guardar desde la página completa "Nuevo artículo" ---

    $(document).on('click', '#btnGuardarArticuloPagina', async function () {
        const serieSeleccionada = $('#selectSerieArticulo').val();
        if (!serieSeleccionada) {
            App.mostrarError('Debes seleccionar una serie.');
            return;
        }

        // La vista previa del campo Código (deshabilitado cuando la serie no es manual) es solo
        // cosmética -- el código real lo calcula y asigna la API al momento de guardar, así que ya
        // no se envía nada calculado aquí para series no manuales.
        const datos = aplicarCamposPos(App.recolectarFormulario('#formArticuloCrear'), '#formArticuloCrear');
        datos.Serie = serieSeleccionada;

        // Primero se validan las filas de inventario por almacén (la sección solo existe con permiso de Actualizar).
        if (!ArticuloAlmacenes.validar()) {
            // La sección vive en la pestaña Inventario: se muestra para que se vean los errores por fila.
            const pestanaInventario = document.querySelector('[data-bs-target="#tabInventario"]');
            if (pestanaInventario) bootstrap.Tab.getOrCreateInstance(pestanaInventario).show();
            App.mostrarError('Revisa los datos de inventario por almacén: hay filas con errores.');
            return;
        }

        const $boton = $(this).prop('disabled', true);
        let redirigir = false;
        try {
            const respuesta = await App.enviarJson('/Articulos/Crear', 'POST', datos);
            if (!respuesta.resultado) {
                App.mostrarError(respuesta.mensaje);
                return;
            }

            // Con el código real devuelto por la API se guarda la configuración por almacén (se omite si no se configuró nada).
            const respuestaAlmacenes = await ArticuloAlmacenes.guardar(respuesta.codigo);
            if (!respuestaAlmacenes.resultado) {
                await Swal.fire({
                    icon: 'warning',
                    title: 'Artículo creado',
                    text: `El artículo "${respuesta.codigo}" se creó, pero no se pudo guardar el inventario por almacén (${respuestaAlmacenes.mensaje}). Vuelve a configurarlo desde «Editar».`
                });
            } else {
                await App.mostrarExito(`Artículo "${respuesta.codigo}" creado correctamente.`);
            }
            redirigir = true; // el artículo ya existe: se sale de la página para no duplicarlo con un segundo guardado
            window.location.href = '/Articulos';
        } finally {
            if (!redirigir) $boton.prop('disabled', false);
        }
    });

    // Sección "Datos de inventario" de la página "Nuevo": filas de los almacenes activos, sin existencias aún.
    if ($('#inventarioAlmacenes').length > 0 && $('#formArticuloCrear').length > 0) {
        ArticuloAlmacenes.cargar('#inventarioAlmacenes', '/Articulos/AlmacenesNuevo');
    }
});
