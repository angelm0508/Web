$(function () {
    const LOGO_TIPOS = ['image/png', 'image/jpeg'];
    const LOGO_MAX_BYTES = 1024 * 1024; // 1 MB

    const $pagina = $('#empresaPagina');
    if ($pagina.length === 0) return;

    const $pais = $('#selectPaisEmpresa');
    const $departamento = $('#selectDepartamentoEmpresa');
    const $municipio = $('#selectMunicipioEmpresa');
    const $imagen = $('#logoEmpresaVista');
    const $sinLogo = $('#logoEmpresaSin');
    const $archivo = $('#logoEmpresaArchivo');
    const $btnQuitar = $('#btnQuitarLogoEmpresa');

    // Si los datos no se pudieron cargar no hay «Guardar»: solo se puede reintentar.
    $('#btnReintentarEmpresa').on('click', () => window.location.reload());

    // --- Cascada País -> Departamento -> Municipio (catálogos completos en la página, filtrados aquí) ---

    const datosEl = document.getElementById('datosUbicacionEmpresa');
    const catalogo = datosEl ? JSON.parse(datosEl.textContent) : { departamentos: [], municipios: [] };

    // Las opciones se arman con .text()/.val() (nunca con HTML) para no inyectar el texto de los catálogos.
    function agregarOpcion($select, valor, texto) {
        $select.append($('<option>').val(valor).text(texto));
    }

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

    // Valores guardados de la empresa.
    const paisActual = $pais.data('actual');
    const departamentoActual = $departamento.data('actual');
    const municipioActual = $municipio.data('actual');
    if (paisActual) $pais.val(String(paisActual));
    poblarDepartamentos($pais.val(), departamentoActual ? String(departamentoActual) : null);
    poblarMunicipios($pais.val(), $departamento.val(), municipioActual ? String(municipioActual) : null);

    // --- Guardar datos ---

    function textoONulo(selector) {
        const valor = String($(selector).val() ?? '').trim();
        return valor === '' ? null : valor;
    }

    // Tras guardar, la página no se recarga: se vuelve a consultar el pie de auditoría. Con el primer guardado la empresa
    // pasa a existir, así que se quita el aviso de «sin configurar» y el pie aparece.
    function actualizarAuditoria() {
        $('#empresaSinConfigurar').remove();
        window.Auditoria?.refrescar($pagina.find('[data-auditoria]').attr('data-id', '1'));
    }

    $('#btnGuardarEmpresa').on('click', async function () {
        const datos = {
            razonSocial: textoONulo('#RazonSocial'),
            nombreComercial: textoONulo('#NombreComercial'),
            nit: textoONulo('#Nit'),
            calle: textoONulo('#Calle'),
            zona: textoONulo('#Zona'),
            codigoPostal: textoONulo('#CodigoPostal'),
            codPais: textoONulo('#selectPaisEmpresa'),
            codDepartamento: textoONulo('#selectDepartamentoEmpresa'),
            codMunicipio: textoONulo('#selectMunicipioEmpresa'),
            telefono1: textoONulo('#Telefono1'),
            telefono2: textoONulo('#Telefono2'),
            correo: textoONulo('#Correo'),
            sitioWeb: textoONulo('#SitioWeb'),
            gerente: textoONulo('#Gerente'),
            diasAvisoVencimiento: null
        };

        // Vacío = null (la API conserva el valor guardado). Un texto no numérico también llega vacío: se distingue con badInput.
        const $dias = $('#DiasAvisoVencimiento');
        const textoDias = textoONulo('#DiasAvisoVencimiento');
        const dias = textoDias === null ? null : Number(textoDias);
        if ($dias[0].validity.badInput || (dias !== null && !(Number.isInteger(dias) && dias >= 0 && dias <= 3650))) {
            $dias.addClass('is-invalid').trigger('focus');
            App.mostrarError('Los días de aviso deben ser un número entero entre 0 y 3650.');
            return;
        }
        $dias.removeClass('is-invalid');
        datos.diasAvisoVencimiento = dias;

        if (!datos.razonSocial) {
            $('#RazonSocial').addClass('is-invalid').trigger('focus');
            App.mostrarError('La razón social es obligatoria.');
            return;
        }
        $('#RazonSocial').removeClass('is-invalid');

        // Candado contra doble clic mientras se envía.
        const $boton = $(this);
        if ($boton.prop('disabled')) return;
        $boton.prop('disabled', true);
        try {
            const respuesta = await App.enviarJson('/Empresa/Guardar', 'POST', datos);
            if (!respuesta.resultado) {
                App.mostrarError(respuesta.mensaje);
                return;
            }
            actualizarAuditoria();
            App.mostrarExito('Datos de la empresa guardados correctamente.');
        } finally {
            $boton.prop('disabled', false);
        }
    });

    // --- Logo ---

    function mostrarLogo(tiene) {
        if (tiene) {
            // El parámetro de versión evita que el navegador muestre la imagen anterior en caché.
            $imagen.attr('src', `/Marca/Logo?v=${Date.now()}`).removeClass('d-none');
            $sinLogo.addClass('d-none');
        } else {
            $imagen.addClass('d-none').removeAttr('src');
            $sinLogo.text('Sin logo').removeClass('d-none');
        }
        $btnQuitar.prop('disabled', !tiene);
    }

    // Si la vista previa no carga, se avisa en lugar de dejar un ícono de imagen rota.
    $imagen.on('error', function () {
        $imagen.addClass('d-none');
        $sinLogo.text('No se pudo cargar la vista previa').removeClass('d-none');
    });

    // Respuesta JSON del servidor; si no lo es (p. ej. 413 por tamaño), se devuelve un mensaje genérico.
    async function leerRespuesta(respuesta) {
        try {
            return await respuesta.json();
        } catch (e) {
            return { resultado: false, mensaje: 'El servidor no pudo procesar la solicitud.' };
        }
    }

    // Validación en el navegador (la API vuelve a validar tipo por firma de archivo y tamaño).
    function validarLogo(archivo) {
        if (!archivo) return 'Seleccione un archivo de imagen.';
        if (!LOGO_TIPOS.includes(archivo.type)) return 'El logo debe ser una imagen PNG o JPG.';
        if (archivo.size > LOGO_MAX_BYTES) return 'El logo no puede pesar más de 1 MB.';
        return null;
    }

    $('#btnSubirLogoEmpresa').on('click', async function () {
        const archivo = $archivo[0].files[0];
        const error = validarLogo(archivo);
        if (error) {
            App.mostrarError(error);
            return;
        }

        const $boton = $(this);
        if ($boton.prop('disabled')) return;
        $boton.prop('disabled', true);
        try {
            const formulario = new FormData();
            formulario.append('archivo', archivo);
            let datos;
            try {
                const respuesta = await fetch('/Empresa/SubirLogo', {
                    method: 'POST',
                    headers: { 'X-CSRF-TOKEN': App.csrfToken() },
                    body: formulario
                });
                datos = await leerRespuesta(respuesta);
            } catch (e) {
                datos = { resultado: false, mensaje: 'No se pudo conectar con el servidor.' };
            }

            if (!datos.resultado) {
                App.mostrarError(datos.mensaje);
                return;
            }
            $archivo.val('');
            mostrarLogo(true);
            actualizarAuditoria();
            App.mostrarExito('Logo actualizado correctamente.');
        } finally {
            $boton.prop('disabled', false);
        }
    });

    $btnQuitar.on('click', async function () {
        const confirmacion = await Swal.fire({
            icon: 'warning',
            title: '¿Quitar el logo?',
            text: 'La empresa quedará sin logo.',
            showCancelButton: true,
            confirmButtonText: 'Quitar',
            cancelButtonText: 'Cancelar',
            confirmButtonColor: '#dc3545'
        });
        if (!confirmacion.isConfirmed) return;

        const $boton = $(this);
        if ($boton.prop('disabled')) return;
        $boton.prop('disabled', true);
        let quitado = false;
        try {
            let datos;
            try {
                const respuesta = await fetch('/Empresa/QuitarLogo', {
                    method: 'POST',
                    headers: { 'X-CSRF-TOKEN': App.csrfToken() }
                });
                datos = await leerRespuesta(respuesta);
            } catch (e) {
                datos = { resultado: false, mensaje: 'No se pudo conectar con el servidor.' };
            }

            if (!datos.resultado) {
                App.mostrarError(datos.mensaje);
                return;
            }
            quitado = true;
            $archivo.val('');
            mostrarLogo(false);
            actualizarAuditoria();
            App.mostrarExito('Logo quitado correctamente.');
        } finally {
            // Tras quitarlo con éxito el botón queda deshabilitado (ya no hay logo); si falló, se puede reintentar.
            if (!quitado) $boton.prop('disabled', false);
        }
    });
});
