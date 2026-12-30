$(function () {
    const datosPermisosEl = document.getElementById('datosPermisosDepartamentosEmpleado');
    const permisos = datosPermisosEl ? JSON.parse(datosPermisosEl.textContent) : { actualizar: true, eliminar: true };
    // Escapa texto de usuario para interpolarlo en HTML y en atributos entre comillas dobles.
    const escapar = v => $('<div>').text(v ?? '').html().replace(/"/g, '&quot;');
    // Escapa solo al pintar; para buscar y ordenar devuelve el texto plano.
    const textoSeguro = (d, t) => t === 'display' ? escapar(d) : (d || '');

    const tabla = $('#tblDepartamentosEmpleado').DataTable({
        ajax: { url: '/DepartamentosEmpleado/ObtenerTodos', dataSrc: App.dataSrcTabla },
        columns: [
            { data: 'nombre', render: textoSeguro },
            { data: 'descripcion', render: textoSeguro },
            {
                data: 'entry', orderable: false, searchable: false, className: 'text-end',
                render: entry => `
                    ${permisos.actualizar ? `<button class="btn btn-sm btn-outline-primary btn-editar" data-entry="${escapar(entry)}"><i class="fa-solid fa-pen"></i></button>` : ''}
                    ${permisos.eliminar ? `<button class="btn btn-sm btn-outline-danger btn-eliminar" data-entry="${escapar(entry)}"><i class="fa-solid fa-trash"></i></button>` : ''}
                `
            }
        ],
        dom: App.domTablaFija,
        language: App.datatableEsEs
    });

    function recargarTabla() { tabla.ajax.reload(null, false); }

    function abrirModal(html) {
        $('#contenidoModal').html(html);
        new bootstrap.Modal('#modalFormulario').show();
    }

    async function cargarFormulario(url, datos) {
        try {
            abrirModal(await $.get(url, datos));
        } catch (e) {
            App.mostrarError('No se pudo cargar el formulario.');
        }
    }

    $('#btnNuevo').on('click', () => cargarFormulario('/DepartamentosEmpleado/FormularioCrear'));

    $('#tblDepartamentosEmpleado').on('click', '.btn-editar', function () {
        cargarFormulario('/DepartamentosEmpleado/FormularioEditar', { entry: $(this).data('entry') });
    });

    $('#tblDepartamentosEmpleado').on('click', '.btn-eliminar', async function () {
        const entry = $(this).data('entry');
        const fila = tabla.row($(this).closest('tr')).data();
        const confirmado = await App.confirmarEliminar(`Se eliminará el departamento "${fila?.nombre ?? entry}".`);
        if (!confirmado) return;

        const respuesta = await App.eliminar(`/DepartamentosEmpleado/Eliminar?entry=${encodeURIComponent(entry)}`);
        if (!respuesta.resultado) {
            App.mostrarError(respuesta.mensaje);
            return;
        }
        App.mostrarExito(respuesta.mensaje || 'Departamento eliminado correctamente.');
        recargarTabla();
    });

    $(document).on('click', '#btnGuardarDepartamentoEmpleado', async function () {
        const $boton = $(this);
        const esEdicion = $boton.data('edicion') === true || $boton.data('edicion') === 'true';
        const entry = $boton.data('entry');

        const datos = App.recolectarFormulario('#formDepartamentoEmpleado');
        const url = esEdicion ? `/DepartamentosEmpleado/Editar?entry=${encodeURIComponent(entry)}` : '/DepartamentosEmpleado/Crear';

        if ($boton.prop('disabled')) return;
        $boton.prop('disabled', true);
        try {
            const respuesta = await App.enviarJson(url, 'POST', datos);
            if (!respuesta.resultado) {
                App.mostrarError(respuesta.mensaje);
                return;
            }
            bootstrap.Modal.getInstance(document.getElementById('modalFormulario')).hide();
            // Un guardado idéntico (sin cambios) vuelve como éxito con dato = false.
            if (esEdicion && respuesta.dato === false) {
                App.mostrarExito('Sin cambios.');
            } else {
                App.mostrarExito(esEdicion ? 'Departamento actualizado correctamente.' : 'Departamento creado correctamente.');
            }
            recargarTabla();
        } finally {
            $boton.prop('disabled', false);
        }
    });
});
