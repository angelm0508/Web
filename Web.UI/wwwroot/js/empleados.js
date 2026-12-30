$(function () {
    const datosPermisosEl = document.getElementById('datosPermisosEmpleados');
    const permisos = datosPermisosEl ? JSON.parse(datosPermisosEl.textContent) : { actualizar: true, eliminar: true };
    // Escapa texto de usuario para interpolarlo en HTML y en atributos entre comillas dobles.
    const escapar = v => $('<div>').text(v ?? '').html().replace(/"/g, '&quot;');
    // Escapa solo al pintar; para buscar y ordenar devuelve el texto plano.
    const textoSeguro = (d, t) => t === 'display' ? escapar(d) : (d || '');

    const tabla = $('#tblEmpleados').DataTable({
        ajax: { url: '/Empleados/ObtenerTodos', dataSrc: App.dataSrcTabla },
        columns: [
            { data: 'codigo', render: textoSeguro },
            { data: 'nombreCompleto', render: textoSeguro },
            { data: 'puesto', render: textoSeguro },
            { data: 'nombreDepartamento', render: textoSeguro },
            { data: 'telefonoMovil', render: textoSeguro },
            { data: 'codigoUsuario', render: textoSeguro },
            { data: 'activo', render: d => d === 'S' ? '<span class="badge text-bg-success">Sí</span>' : '<span class="badge text-bg-secondary">No</span>' },
            {
                data: 'codigo', orderable: false, searchable: false, className: 'text-end',
                render: codigo => `
                    ${permisos.actualizar ? `<button class="btn btn-sm btn-outline-primary btn-editar" data-codigo="${escapar(codigo)}"><i class="fa-solid fa-pen"></i></button>` : ''}
                    ${permisos.eliminar ? `<button class="btn btn-sm btn-outline-danger btn-eliminar" data-codigo="${escapar(codigo)}"><i class="fa-solid fa-trash"></i></button>` : ''}
                `
            }
        ],
        dom: App.domTablaFija,
        language: App.datatableEsEs
    });

    function recargarTabla() { tabla.ajax.reload(null, false); }

    function abrirModal(html) {
        $('#contenidoModal').html(html);
        inicializarUbicaciones();
        new bootstrap.Modal('#modalFormulario').show();
    }

    async function cargarFormulario(url, datos) {
        try {
            abrirModal(await $.get(url, datos));
        } catch (e) {
            // El servidor responde el motivo en texto plano (p. ej. catálogos de ubicación no disponibles).
            App.mostrarError((e && e.responseText) || 'No se pudo cargar el formulario.');
        }
    }

    // --- Cascada País -> Departamento -> Municipio (dirección de trabajo y de casa; catálogos completos en el modal) ---

    // Las opciones se arman con .text()/.val() (nunca con HTML) para no inyectar el texto de los catálogos.
    function agregarOpcion($select, valor, texto) {
        $select.append($('<option>').val(valor).text(texto));
    }

    function inicializarUbicaciones() {
        const datosEl = document.getElementById('datosUbicacionEmpleado');
        if (!datosEl) return;
        const catalogo = JSON.parse(datosEl.textContent);
        ['Trabajo', 'Casa'].forEach(prefijo => inicializarCascada(catalogo, prefijo));
    }

    function inicializarCascada(catalogo, prefijo) {
        const $pais = $(`#${prefijo}CodPais`);
        const $departamento = $(`#${prefijo}CodDepartamento`);
        const $municipio = $(`#${prefijo}CodMunicipio`);

        function poblarDepartamentos(codigoPais, seleccionar) {
            $departamento.empty();
            if (!codigoPais) {
                agregarOpcion($departamento, '', '-- Seleccione un país primero --');
                return;
            }
            agregarOpcion($departamento, '', '-- Seleccione --');
            catalogo.departamentos
                .filter(d => d.pais === codigoPais)
                .forEach(d => agregarOpcion($departamento, d.codigo, d.nombre ?? d.codigo));
            if (seleccionar) $departamento.val(seleccionar);
        }

        function poblarMunicipios(codigoPais, codigoDepartamento, seleccionar) {
            $municipio.empty();
            if (!codigoPais || !codigoDepartamento) {
                agregarOpcion($municipio, '', '-- Seleccione un departamento primero --');
                return;
            }
            agregarOpcion($municipio, '', '-- Seleccione --');
            catalogo.municipios
                .filter(m => m.pais === codigoPais && m.departamento === codigoDepartamento)
                .forEach(m => agregarOpcion($municipio, m.codigo, m.nombre ?? m.codigo));
            if (seleccionar) $municipio.val(seleccionar);
        }

        $pais.on('change', function () {
            poblarDepartamentos(this.value, null);
            poblarMunicipios(null, null, null);
        });

        $departamento.on('change', function () {
            poblarMunicipios($pais.val(), this.value, null);
        });

        // Valores guardados del empleado (modo edición).
        const departamentoActual = $departamento.data('actual');
        const municipioActual = $municipio.data('actual');
        poblarDepartamentos($pais.val(), departamentoActual ? String(departamentoActual) : null);
        poblarMunicipios($pais.val(), $departamento.val(), municipioActual ? String(municipioActual) : null);
    }

    // --- Acciones ---

    $('#btnNuevo').on('click', () => cargarFormulario('/Empleados/FormularioCrear'));

    $('#tblEmpleados').on('click', '.btn-editar', function () {
        cargarFormulario('/Empleados/FormularioEditar', { codigo: $(this).data('codigo') });
    });

    $('#tblEmpleados').on('click', '.btn-eliminar', async function () {
        const codigo = $(this).data('codigo');
        const confirmado = await App.confirmarEliminar(`Se eliminará el empleado "${codigo}". Si ya tiene documentos no se podrá eliminar: márquelo como inactivo.`);
        if (!confirmado) return;

        const respuesta = await App.eliminar(`/Empleados/Eliminar?codigo=${encodeURIComponent(codigo)}`);
        if (!respuesta.resultado) {
            App.mostrarError(respuesta.mensaje);
            return;
        }
        App.mostrarExito(respuesta.mensaje || 'Empleado eliminado correctamente.');
        recargarTabla();
    });

    // Marca el campo obligatorio vacío, abre la pestaña que lo contiene y avisa.
    function validarObligatorios(esEdicion) {
        const campos = [
            { selector: '#Codigo', etiqueta: 'El código', aplica: !esEdicion },
            { selector: '#Nombre', etiqueta: 'El nombre', aplica: true },
            { selector: '#Apellido', etiqueta: 'El apellido', aplica: true }
        ];
        let primero = null;
        campos.filter(c => c.aplica).forEach(c => {
            const $campo = $(`#formEmpleado ${c.selector}`);
            const vacio = String($campo.val() ?? '').trim() === '';
            $campo.toggleClass('is-invalid', vacio);
            if (vacio && !primero) primero = c;
        });
        if (!primero) return true;

        bootstrap.Tab.getOrCreateInstance(document.getElementById('tabEmpleadoGeneral')).show();
        $(`#formEmpleado ${primero.selector}`).trigger('focus');
        App.mostrarError(`${primero.etiqueta} es obligatorio.`);
        return false;
    }

    $(document).on('click', '#btnGuardarEmpleado', async function () {
        const $boton = $(this);
        const esEdicion = $boton.data('edicion') === true || $boton.data('edicion') === 'true';
        const codigo = $boton.data('codigo');

        if (!validarObligatorios(esEdicion)) return;

        // Con el código bloqueado (readonly) el campo igual viaja en el formulario; en edición el código va en la URL.
        const datos = App.recolectarFormulario('#formEmpleado');
        const url = esEdicion ? `/Empleados/Editar?codigo=${encodeURIComponent(codigo)}` : '/Empleados/Crear';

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
                App.mostrarExito(esEdicion ? 'Empleado actualizado correctamente.' : 'Empleado creado correctamente.');
            }
            recargarTabla();
        } finally {
            $boton.prop('disabled', false);
        }
    });
});
