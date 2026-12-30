$(function () {
    const escapar = v => $('<div>').text(v ?? '').html();

    const tabla = $('#tblUsuarios').DataTable({
        ajax: { url: '/Usuarios/ObtenerTodos', dataSrc: App.dataSrcTabla },
        columns: [
            { data: 'codigo', render: d => escapar(d) },
            { data: 'nombre', render: d => escapar(d) },
            {
                data: 'codigoEmpleado',
                render: (d, tipo, fila) => d ? escapar(fila.nombreEmpleado ? `${d} - ${fila.nombreEmpleado}` : d) : ''
            },
            {
                data: 'superUsuario',
                render: d => d === 'S' ? '<span class="badge text-bg-primary">Sí</span>' : ''
            },
            {
                data: 'bloqueado',
                render: d => d === 'S' ? '<span class="badge text-bg-danger">Bloqueado</span>' : '<span class="badge text-bg-success">Activo</span>'
            },
            {
                data: 'id', orderable: false, className: 'text-end',
                render: (id, tipo, fila) => {
                    // SAP-style: las autorizaciones de un superusuario no se pueden restringir.
                    const permisos = fila.superUsuario === 'S'
                        ? ''
                        : `<a class="btn btn-sm btn-outline-primary" href="/Usuarios/Permisos?usuarioId=${id}"><i class="fa-solid fa-key"></i> Permisos</a>`;
                    return `
                        ${permisos}
                        <button class="btn btn-sm btn-outline-secondary btn-editar"><i class="fa-solid fa-pen"></i></button>
                        <button class="btn btn-sm btn-outline-danger btn-eliminar"><i class="fa-solid fa-trash"></i></button>
                    `;
                }
            }
        ],
        dom: App.domTablaFija,
        language: App.datatableEsEs
    });

    function recargarTabla() { tabla.ajax.reload(null, false); }

    const TEXTO_AYUDA_EMPLEADO = $('#ayudaEmpleado').text().trim();

    // Arma el select de empleados: «Sin empleado», el empleado actual del usuario (siempre, aunque ya esté inactivo o la lista
    // no cargue, para que guardar no lo quite) y, si la lista cargó, los activos. Los que ya tienen otro usuario salen
    // deshabilitados (la API también lo rechaza).
    function poblarEmpleados(usuario, lista) {
        const $select = $('#CodigoEmpleado').empty().append(new Option('-- Sin empleado --', ''));
        const actual = usuario?.codigoEmpleado ?? '';
        const enOtros = {};
        tabla.rows().data().toArray().forEach(u => {
            if (u.codigoEmpleado && (!usuario || u.id !== usuario.id)) enOtros[u.codigoEmpleado.toLowerCase()] = u.codigo;
        });
        const vistos = new Set();
        (lista || []).forEach(e => {
            vistos.add(e.codigo);
            const dueno = enOtros[e.codigo.toLowerCase()];
            const texto = `${e.codigo} - ${e.nombreCompleto || e.codigo}${dueno ? ` (ya enlazado a ${dueno})` : ''}`;
            const opcion = new Option(texto, e.codigo);
            if (dueno) opcion.disabled = true;
            $select.append(opcion);
        });
        if (actual && !vistos.has(actual)) {
            const nombre = usuario.nombreEmpleado ? ` - ${usuario.nombreEmpleado}` : '';
            $select.append(new Option(`${actual}${nombre}${lista ? ' (inactivo)' : ''}`, actual));
        }
        $select.val(actual);
    }

    async function cargarEmpleados(usuario) {
        poblarEmpleados(usuario, null);
        $('#ayudaEmpleado').text(TEXTO_AYUDA_EMPLEADO);
        let lista = null;
        try {
            const respuesta = await $.ajax({ url: '/Empleados/Selector', dataType: 'json' });
            if (respuesta && respuesta.resultado && Array.isArray(respuesta.dato)) lista = respuesta.dato;
        } catch { /* se informa abajo */ }
        // El modal pudo cerrarse o abrirse para otro usuario mientras llegaba la lista.
        if (($('#usuarioIdActual').val() || '') !== String(usuario?.id ?? '')) return;
        if (lista) {
            poblarEmpleados(usuario, lista);
        } else {
            $('#CodigoEmpleado').prop('disabled', true);
            $('#ayudaEmpleado').text('No se pudo cargar la lista de empleados; se conserva el actual.');
        }
    }

    function abrirModal(usuario) {
        $('#CodigoEmpleado').prop('disabled', false);
        cargarEmpleados(usuario);
        $('#Password, #ConfirmarPassword').val('');
        $('#Password').data('previo', '');
        // Pie de auditoría del usuario abierto (vacío = nuevo, oculto). Se fuerza la consulta porque reabrir el mismo
        // usuario después de guardarlo no cambia data-id.
        const $pie = $('#modalFormulario [data-auditoria]').attr('data-id', $('#usuarioIdActual').val());
        window.Auditoria?.refrescar($pie);
        bootstrap.Modal.getOrCreateInstance('#modalFormulario').show();
    }

    $('#btnNuevo').on('click', function () {
        $('#tituloModal').text('Nuevo usuario');
        $('#usuarioIdActual').val('');
        $('#formUsuario')[0].reset();
        $('#Codigo').prop('readonly', false);
        $('#ayudaPasswordEdicion').addClass('d-none');
        abrirModal(null);
    });

    $('#tblUsuarios').on('click', '.btn-editar', function () {
        const usuario = tabla.row($(this).closest('tr')).data();
        if (!usuario) return;
        $('#tituloModal').text('Editar usuario');
        $('#usuarioIdActual').val(usuario.id);
        $('#Codigo').val(usuario.codigo ?? '').prop('readonly', true);
        $('#Nombre').val(usuario.nombre ?? '');
        $('#Email').val(usuario.email ?? '');
        $('#SuperUsuario').prop('checked', usuario.superUsuario === 'S');
        $('#Bloqueado').prop('checked', usuario.bloqueado === 'S');
        $('#CambiarPassword').prop('checked', usuario.cambiarPassword === 'S');
        $('#ayudaPasswordEdicion').removeClass('d-none');
        abrirModal(usuario);
    });

    // Como SAP B1: al ponerle una contraseña nueva a otro usuario, se le exige cambiarla al entrar
    // (se puede desmarcar). Al editarse a uno mismo no se marca sola. Solo se marca cuando el campo
    // pasa de vacío a tener texto, para no volver a marcarla en cada tecla si el admin la desmarcó.
    $('#Password').on('input', function () {
        const valor = $(this).val() || '';
        const previo = $(this).data('previo') || '';
        $(this).data('previo', valor);
        if (!valor || previo) return;
        const id = $('#usuarioIdActual').val();
        const esUnoMismo = id && id === ($('#usuarioSesionId').val() || '');
        if (!esUnoMismo) $('#CambiarPassword').prop('checked', true);
    });

    $('#tblUsuarios').on('click', '.btn-eliminar', async function () {
        const usuario = tabla.row($(this).closest('tr')).data();
        if (!usuario) return;
        const boton = $(this);
        if (boton.prop('disabled')) return;
        const confirmado = await App.confirmarEliminar(`Se eliminará el usuario ${usuario.codigo}. No podrá iniciar sesión.`);
        if (!confirmado) return;

        boton.prop('disabled', true);
        try {
            const respuesta = await App.enviarJson(`/Usuarios/Eliminar?id=${usuario.id}`, 'POST', {});
            if (!respuesta.resultado) {
                App.mostrarError(respuesta.mensaje);
                return;
            }
            App.mostrarExito('Usuario eliminado correctamente.');
            recargarTabla();
        } finally {
            boton.prop('disabled', false);
        }
    });

    $('#btnGuardar').on('click', async function () {
        const id = $('#usuarioIdActual').val();
        const codigo = ($('#Codigo').val() || '').trim();
        const nombre = ($('#Nombre').val() || '').trim();
        const email = ($('#Email').val() || '').trim();
        const password = $('#Password').val() || '';
        const confirmacion = $('#ConfirmarPassword').val() || '';

        if (!codigo) { App.mostrarError('El código es obligatorio.'); return; }
        if (!nombre) { App.mostrarError('El nombre es obligatorio.'); return; }
        if (!id && !password) { App.mostrarError('La contraseña es obligatoria para un usuario nuevo.'); return; }
        if (password.length > 0 && password.trim().length === 0) { App.mostrarError('La contraseña no puede estar vacía ni contener solo espacios.'); return; }
        if (!password && confirmacion) { App.mostrarError('Escribe la nueva contraseña o deja ambos campos vacíos.'); return; }
        if (password) {
            if (password.length < 8) { App.mostrarError('La contraseña debe tener al menos 8 caracteres.'); return; }
            if (password.toLowerCase() === codigo.toLowerCase()) { App.mostrarError('La contraseña no puede ser igual al código de usuario.'); return; }
            if (password !== confirmacion) { App.mostrarError('La contraseña y su confirmación no coinciden.'); return; }
        }

        const datos = {
            Codigo: codigo,
            Nombre: nombre,
            Email: email || null,
            CodigoEmpleado: $('#CodigoEmpleado').val() || null,
            SuperUsuario: $('#SuperUsuario').is(':checked') ? 'S' : 'N',
            Bloqueado: $('#Bloqueado').is(':checked') ? 'S' : 'N',
            CambiarPassword: $('#CambiarPassword').is(':checked') ? 'S' : 'N'
        };
        if (password) datos.Password = password;

        const url = id ? `/Usuarios/Editar?id=${id}` : '/Usuarios/Crear';
        const boton = $('#btnGuardar');
        if (boton.prop('disabled')) return;
        boton.prop('disabled', true);
        try {
            const respuesta = await App.enviarJson(url, 'POST', datos);
            if (!respuesta.resultado) {
                App.mostrarError(respuesta.mensaje);
                return;
            }
            bootstrap.Modal.getOrCreateInstance('#modalFormulario').hide();
            App.mostrarExito(id ? 'Usuario actualizado correctamente.' : 'Usuario creado correctamente.');
            recargarTabla();
        } finally {
            boton.prop('disabled', false);
        }
    });
});
