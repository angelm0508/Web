$(function () {
    const datosPermisosEl = document.getElementById('datosPermisosSucursales');
    const permisos = datosPermisosEl ? JSON.parse(datosPermisosEl.textContent) : { actualizar: true, eliminar: true };
    const escapar = t => String(t ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    const tabla = $('#tblSucursales').DataTable({
        ajax: { url: '/Sucursales/ObtenerTodos', dataSrc: App.dataSrcTabla },
        columns: [
            { data: 'codigo' },
            { data: 'nombre', render: (d, tipo) => tipo === 'display' ? escapar(d) : d },
            { data: 'telefono', render: (d, tipo) => tipo === 'display' ? escapar(d) : d },
            { data: 'municipio', render: (d, tipo) => tipo === 'display' ? escapar(d) : d },
            { data: 'activa', render: d => d === 'S' ? '<span class="badge text-bg-success">Sí</span>' : '<span class="badge text-bg-secondary">No</span>' },
            {
                data: 'codigo', orderable: false, className: 'text-end',
                render: codigo => {
                    const c = escapar(codigo);
                    return `
                        ${permisos.actualizar ? `<button class="btn btn-sm btn-outline-primary btn-editar" data-codigo="${c}"><i class="fa-solid fa-pen"></i></button>` : ''}
                        ${permisos.eliminar ? `<button class="btn btn-sm btn-outline-danger btn-eliminar" data-codigo="${c}"><i class="fa-solid fa-trash"></i></button>` : ''}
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
        inicializarSelectsUbicacion();
    }

    /** Dropdowns en cascada País -> Departamento -> Municipio, filtrados en el navegador. */
    function inicializarSelectsUbicacion() {
        const datosEl = document.getElementById('datosUbicacion');
        if (!datosEl) return;

        const { departamentos, municipios, departamentoActual, municipioActual } = JSON.parse(datosEl.textContent);
        const $selectPais = $('#selectPais');
        const $selectDepartamento = $('#selectDepartamento');
        const $selectMunicipio = $('#selectMunicipio');

        function poblarDepartamentos(codigoPais, seleccionar) {
            $selectDepartamento.html('<option value="">-- Seleccione --</option>');
            departamentos
                .filter(d => d.pais === codigoPais)
                .forEach(d => $selectDepartamento.append($('<option>').val(d.codigo).text(d.nombre ?? d.codigo)));
            if (seleccionar) $selectDepartamento.val(seleccionar);
        }

        function poblarMunicipios(codigoPais, codigoDepartamento, seleccionar) {
            $selectMunicipio.html('<option value="">-- Seleccione --</option>');
            municipios
                .filter(m => m.pais === codigoPais && m.departamento === codigoDepartamento)
                .forEach(m => $selectMunicipio.append($('<option>').val(m.codigo).text(m.nombre ?? m.codigo)));
            if (seleccionar) $selectMunicipio.val(seleccionar);
        }

        $selectPais.off('change').on('change', function () {
            poblarDepartamentos(this.value, null);
            $selectMunicipio.html('<option value="">-- Seleccione un departamento primero --</option>');
        });

        $selectDepartamento.off('change').on('change', function () {
            poblarMunicipios($selectPais.val(), this.value, null);
        });

        // Modo edición: reconstruir la cascada con los valores ya guardados.
        if ($selectPais.val()) {
            poblarDepartamentos($selectPais.val(), departamentoActual);
            if (departamentoActual) {
                poblarMunicipios($selectPais.val(), departamentoActual, municipioActual);
            }
        }
    }

    // El código de sucursal siempre va en mayúsculas.
    $(document).on('input', '#formSucursal [name=Codigo]', function () { this.value = this.value.toUpperCase(); });

    $('#btnNuevo').on('click', async function () {
        const html = await $.get('/Sucursales/FormularioCrear');
        abrirModal(html);
    });

    $('#tblSucursales').on('click', '.btn-editar', async function () {
        const codigo = $(this).data('codigo');
        const html = await $.get('/Sucursales/FormularioEditar', { codigo });
        abrirModal(html);
    });

    $('#tblSucursales').on('click', '.btn-eliminar', async function () {
        const codigo = $(this).data('codigo');
        const confirmado = await App.confirmarEliminar(`Se eliminará la sucursal "${codigo}".`);
        if (!confirmado) return;

        const respuesta = await App.eliminar(`/Sucursales/Eliminar?codigo=${encodeURIComponent(codigo)}`);
        if (!respuesta.resultado) {
            App.mostrarError(respuesta.mensaje);
            return;
        }
        App.mostrarExito('Sucursal eliminada correctamente.');
        recargarTabla();
    });

    $(document).on('click', '#btnGuardarSucursal', async function () {
        const $boton = $(this);
        const esEdicion = $boton.data('edicion') === true || $boton.data('edicion') === 'true';
        const codigo = $boton.data('codigo');

        const datos = App.recolectarFormulario('#formSucursal');

        const url = esEdicion ? `/Sucursales/Editar?codigo=${encodeURIComponent(codigo)}` : '/Sucursales/Crear';
        const respuesta = await App.enviarJson(url, 'POST', datos);

        if (!respuesta.resultado) {
            App.mostrarError(respuesta.mensaje);
            return;
        }

        bootstrap.Modal.getInstance(document.getElementById('modalFormulario')).hide();
        App.mostrarExito(esEdicion ? 'Sucursal actualizada correctamente.' : 'Sucursal creada correctamente.');
        recargarTabla();
    });
});
