$(function () {
    const datosPermisosEl = document.getElementById('datosPermisosGruposArticulo');
    const permisos = datosPermisosEl ? JSON.parse(datosPermisosEl.textContent) : { actualizar: true, eliminar: true };
    const tabla = $('#tblGruposArticulo').DataTable({
        ajax: { url: '/GruposArticulo/ObtenerTodos', dataSrc: App.dataSrcTabla },
        columns: [
            { data: 'nombre' },
            {
                data: 'codigo', orderable: false, className: 'text-end',
                render: (codigo, type, row) => {
                    const bloqueado = row.bloqueado === 'S';
                    const atributos = bloqueado ? 'disabled title="Registro bloqueado"' : '';
                    return `
                        ${permisos.actualizar ? `<button class="btn btn-sm btn-outline-primary btn-editar" data-id="${codigo}" ${atributos}><i class="fa-solid fa-pen"></i></button>` : ''}
                        ${permisos.eliminar ? `<button class="btn btn-sm btn-outline-danger btn-eliminar" data-id="${codigo}" ${atributos}><i class="fa-solid fa-trash"></i></button>` : ''}
                    `;
                }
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

    $('#btnNuevo').on('click', async function () {
        const html = await $.get('/GruposArticulo/FormularioCrear');
        abrirModal(html);
    });

    $('#tblGruposArticulo').on('click', '.btn-editar', async function () {
        const id = $(this).data('id');
        const html = await $.get('/GruposArticulo/FormularioEditar', { id });
        abrirModal(html);
    });

    $('#tblGruposArticulo').on('click', '.btn-eliminar', async function () {
        const id = $(this).data('id');
        const confirmado = await App.confirmarEliminar(`Se eliminará el grupo de artículo seleccionado.`);
        if (!confirmado) return;

        const respuesta = await App.eliminar(`/GruposArticulo/Eliminar?id=${encodeURIComponent(id)}`);
        if (!respuesta.resultado) {
            App.mostrarError(respuesta.mensaje);
            return;
        }
        App.mostrarExito('Grupo de artículo eliminado correctamente.');
        recargarTabla();
    });

    $(document).on('click', '#btnGuardarGrupoArticulo', async function () {
        const $boton = $(this);
        const esEdicion = $boton.data('edicion') === true || $boton.data('edicion') === 'true';
        const id = $boton.data('id');

        const datos = App.recolectarFormulario('#formGrupoArticulo');

        const url = esEdicion ? `/GruposArticulo/Editar?id=${encodeURIComponent(id)}` : '/GruposArticulo/Crear';
        const respuesta = await App.enviarJson(url, 'POST', datos);

        if (!respuesta.resultado) {
            App.mostrarError(respuesta.mensaje);
            return;
        }

        // La ventana puede ser la del catálogo o la de alta rápida del formulario de artículo.
        bootstrap.Modal.getInstance($boton.closest('.modal')[0]).hide();
        App.mostrarExito(esEdicion ? 'Grupo de artículo actualizado correctamente.' : 'Grupo de artículo creado correctamente.');
        if (!esEdicion) $(document).trigger('maestro:creado', [{ maestro: 'grupo', valor: respuesta.dato, nombre: datos.Nombre }]);
        recargarTabla();
    });
});
