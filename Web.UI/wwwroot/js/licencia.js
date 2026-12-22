$(function () {
    const $pagina = $('#licenciaPagina');
    if ($pagina.length === 0) return;

    // Si los datos no se pudieron cargar solo se puede reintentar.
    $('#btnReintentarLicencia').on('click', () => window.location.reload());

    // Tras guardar o sincronizar la pantalla se recarga para mostrar el estado nuevo.
    async function terminar(json) {
        if (json && json.resultado) {
            await App.mostrarExito(json.mensaje || 'Listo.');
            window.location.reload();
            return;
        }
        App.mostrarError((json && json.mensaje) || 'No se pudo completar la operación.');
    }

    async function publicar(url, cuerpo) {
        const respuesta = await fetch(url, {
            method: 'POST',
            headers: { 'X-CSRF-TOKEN': App.csrfToken() },
            body: cuerpo
        });
        return respuesta.json();
    }

    $('#btnGuardarClave').on('click', async function () {
        const $boton = $(this);
        const clave = ($('#claveInstalacion').val() || '').toString().trim().toUpperCase();
        if (!clave) {
            App.mostrarError('Escribe la clave de instalación.');
            return;
        }
        if ($pagina.data('tiene-clave') === true || $pagina.attr('data-tiene-clave') === 'true') {
            const confirmacion = await Swal.fire({
                icon: 'warning',
                title: '¿Cambiar la clave de instalación?',
                text: 'La licencia guardada dejará de valer hasta que sincronices o pegues la licencia de la nueva clave.',
                showCancelButton: true,
                confirmButtonText: 'Cambiar',
                cancelButtonText: 'Cancelar'
            });
            if (!confirmacion.isConfirmed) return;
        }
        $boton.prop('disabled', true);
        try {
            await terminar(await App.enviarJson('/Licencia/GuardarClave', 'POST', { clave }));
        } finally {
            $boton.prop('disabled', false);
        }
    });

    $('#btnAplicarLicencia').on('click', async function () {
        const $boton = $(this);
        const texto = ($('#textoLicencia').val() || '').toString().trim();
        const archivo = document.getElementById('archivoLicencia').files[0];
        if (!texto && !archivo) {
            App.mostrarError('Pega la licencia o selecciona un archivo .lic.');
            return;
        }
        const formulario = new FormData();
        if (texto) formulario.append('texto', texto);
        else formulario.append('archivo', archivo);

        $boton.prop('disabled', true);
        try {
            await terminar(await publicar('/Licencia/GuardarArchivo', formulario));
        } catch (e) {
            App.mostrarError('No se pudo conectar con el servidor.');
        } finally {
            $boton.prop('disabled', false);
        }
    });

    $('#btnSincronizar').on('click', async function () {
        const $boton = $(this);
        $boton.prop('disabled', true);
        try {
            await terminar(await publicar('/Licencia/Sincronizar', null));
        } catch (e) {
            App.mostrarError('No se pudo conectar con el servidor.');
        } finally {
            $boton.prop('disabled', false);
        }
    });
});
