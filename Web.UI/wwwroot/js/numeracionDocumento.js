$(function () {
    const datosPermisosEl = document.getElementById('datosPermisosNumeracionDocumento');
    const permisos = datosPermisosEl ? JSON.parse(datosPermisosEl.textContent) : { actualizar: true, eliminar: true };
    const escapar = v => $('<div>').text(v ?? '').html().replace(/"/g, '&quot;');
    // La columna y el selector de sucursal solo se muestran cuando hay más de una sucursal activa (data- de la tabla).
    const hayVariasSucursales = String($('#tblNumeracionDocumento').data('varias-sucursales')) === 'true';
    const tabla = $('#tblNumeracionDocumento').DataTable({
        ajax: { url: '/NumeracionDocumento/ObtenerTodos', dataSrc: App.dataSrcTabla },
        columns: [
            { data: 'docAlias', render: d => d ?? '' },
            { data: 'nombreSerieDefecto', render: d => d ?? '' },
            ...(hayVariasSucursales ? [{ data: 'nombreSucursal', render: (d, type, row) => row.tipoSerieDefecto === 'D' ? (type === 'display' ? escapar(d ?? 'Compartida') : (d ?? 'Compartida')) : '' }] : []),
            { data: 'iniNumero', render: d => d ?? '' },
            { data: 'sigNumero', render: d => d ?? '' },
            { data: 'finNumero', render: d => d ?? '' },
            {
                data: 'clave', orderable: false, className: 'text-end',
                render: codigo => `
                    <button class="btn btn-sm btn-outline-primary btn-editar" data-codigo="${codigo}"${permisos.actualizar ? '' : ' title="Ver"'}><i class="fa-solid ${permisos.actualizar ? 'fa-pen' : 'fa-eye'}"></i></button>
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
        inicializarDetalle();
    }

    $('#tblNumeracionDocumento').on('click', '.btn-editar', async function () {
        const codigo = $(this).data('codigo');
        const html = await $.get('/NumeracionDocumento/FormularioEditar', { codigo });
        abrirModal(html);
    });

    $(document).on('click', '#btnGuardarNumeracionDocumento', async function () {
        const $boton = $(this);
        const codigo = $boton.data('codigo');

        const datos = App.recolectarFormulario('#formNumeracionDocumento');

        const respuesta = await App.enviarJson(`/NumeracionDocumento/Editar?codigo=${encodeURIComponent(codigo)}`, 'POST', datos);
        if (!respuesta.resultado) {
            App.mostrarError(respuesta.mensaje);
            return;
        }

        bootstrap.Modal.getInstance(document.getElementById('modalFormulario')).hide();
        App.mostrarExito('Numeración actualizada correctamente.');
        recargarTabla();
    });

    // --- Detalle (grid anidado): en creación se administra localmente, en edición en vivo contra la API ---

    let lineasLocales = [];
    let lineasRemotas = [];
    let proximoIdLocal = 1;
    let serieOriginalEnEdicion = null;

    function esEdicionDetalle() {
        const v = $('#tblDetalleNumeracion').data('es-edicion');
        return v === true || v === 'true';
    }

    function detalleVariasSucursales() {
        return String($('#tblDetalleNumeracion').data('varias-sucursales')) === 'true';
    }

    /**
     * El selector de sucursal solo aplica a las series de documento (tipo D): para SN y A se oculta y se limpia.
     * Con una sola sucursal activa el grupo queda oculto siempre, pero la serie conserva su valor al editarla.
     */
    function actualizarSucursalSerie() {
        const esDocumento = $('#detTipoSerie').val() === 'D';
        if (!esDocumento) $('#selectSucursalSerie').val('');
        $('#grupoSucursalSerie').toggleClass('d-none', !(esDocumento && detalleVariasSucursales()));
    }

    // Selecciona la sucursal de la serie; si es una sucursal inactiva (no viene en el selector) se agrega
    // como opción para que el guardado no se la quite.
    function seleccionarSucursalSerie(codigo, nombre) {
        const $select = $('#selectSucursalSerie');
        if (codigo && $select.find('option').filter((_, o) => o.value === codigo).length === 0) {
            $select.append($('<option></option>').val(codigo).text(`${nombre ?? codigo} (inactiva)`));
        }
        $select.val(codigo ?? '');
    }

    function inicializarDetalle() {
        lineasLocales = [];
        lineasRemotas = [];
        proximoIdLocal = 1;
        serieOriginalEnEdicion = null;

        const $tabla = $('#tblDetalleNumeracion');
        if ($tabla.length === 0) return;

        if (esEdicionDetalle()) {
            cargarDetalleRemoto();
        } else {
            pintarDetalle();
        }
    }

    async function cargarDetalleRemoto() {
        const codigoObj = $('#tblDetalleNumeracion').data('codigo-obj');
        const respuesta = await $.get('/NumeracionDocumento/ObtenerDetalle', { codigoObj });
        lineasRemotas = (respuesta.resultado && respuesta.dato) ? respuesta.dato : [];
        pintarDetalle();
    }

    function pintarDetalle() {
        const $tbody = $('#tblDetalleNumeracion tbody');
        if ($tbody.length === 0) return;

        // El detalle solo muestra las líneas cuyo subtipo coincide con el del encabezado
        // (el subtipo de la línea no se edita, siempre sigue al del encabezado).
        const subTipoActual = $('#SubTipoDoc').val();
        const listaCompleta = esEdicionDetalle() ? lineasRemotas : lineasLocales;
        const lista = listaCompleta.filter(l => (l.subTipoDoc ?? l.SubTipoDoc) === subTipoActual);

        actualizarComboSerieDfct(lista);

        if (lista.length === 0) {
            $tbody.html(`<tr><td colspan="${detalleVariasSucursales() ? 9 : 8}" class="text-center text-muted">Sin líneas de detalle para este subtipo</td></tr>`);
            return;
        }

        $tbody.html(lista.map(linea => {
            const serie = linea.serie ?? linea.Serie;
            const nombreSerie = linea.nombreSerie ?? linea.NombreSerie;
            const subTipoDoc = linea.subTipoDoc ?? linea.SubTipoDoc;
            const tipoSerie = linea.tipoSerie ?? linea.TipoSerie;
            const iniNumero = linea.iniNumero ?? linea.IniNumero;
            const finNumero = linea.finNumero ?? linea.FinNumero;
            const bloqueado = linea.bloqueado ?? linea.Bloqueado;
            const sucursal = tipoSerie === 'D'
                ? (linea.nombreSucursal ?? linea.NombreSucursal ?? linea.codSucursal ?? linea.CodSucursal ?? 'Compartida')
                : '';
            const estaBloqueada = bloqueado === 'S';
            const clave = esEdicionDetalle() ? serie : linea._id;
            // En edición las líneas se guardan en vivo contra la API: editar requiere Actualizar y eliminar requiere Eliminar.
            const puedeEditarLinea = !esEdicionDetalle() || permisos.actualizar;
            const puedeEliminarLinea = !esEdicionDetalle() || permisos.eliminar;
            return `
                <tr>
                    <td>${serie}</td>
                    <td>${nombreSerie ?? ''}</td>
                    <td>${subTipoDoc ?? ''}</td>
                    <td>${tipoSerie ?? ''}</td>
                    ${detalleVariasSucursales() ? `<td>${escapar(sucursal)}</td>` : ''}
                    <td>${iniNumero ?? ''}</td>
                    <td>${finNumero ?? ''}</td>
                    <td>${estaBloqueada ? 'Sí' : 'No'}</td>
                    <td class="text-end">
                        ${puedeEditarLinea ? `<button type="button" class="btn btn-sm btn-outline-primary btn-editar-linea" data-clave="${clave}" ${estaBloqueada ? 'disabled title="Línea bloqueada"' : ''}><i class="fa-solid fa-pen"></i></button>` : ''}
                        ${puedeEliminarLinea ? `<button type="button" class="btn btn-sm btn-outline-danger btn-eliminar-linea" data-clave="${clave}" ${estaBloqueada ? 'disabled title="Línea bloqueada"' : ''}><i class="fa-solid fa-trash"></i></button>` : ''}
                    </td>
                </tr>
            `;
        }).join(''));
    }

    /**
     * Reconstruye el combo "Serie por defecto" del encabezado a partir de las líneas visibles.
     * Siempre existe una serie "Manual" para cada subtipo de documento, así que el combo nunca
     * queda vacío -- no ofrece una opción "-- Ninguna --" y, si no hay un valor previo válido,
     * selecciona la serie Manual por defecto.
     */
    function actualizarComboSerieDfct(lista) {
        const $combo = $('#SerieDfct');
        if ($combo.length === 0) return;

        const valorPrevio = $combo.val() || $combo.data('serie-dfct-inicial') || '';
        $combo.html('');

        let serieManual = null;
        lista.forEach(linea => {
            const nombreSerie = linea.nombreSerie ?? linea.NombreSerie ?? '';
            const manual = linea.manual ?? linea.Manual;
            if (esEdicionDetalle()) {
                const serie = linea.serie ?? linea.Serie;
                if (manual === 'S' && serieManual === null) serieManual = serie;
                $combo.append(`<option value="${serie}">${nombreSerie}</option>`);
            } else {
                if (manual === 'S' && serieManual === null) serieManual = `local:${linea._id}`;
                $combo.append(`<option value="local:${linea._id}">${nombreSerie} (pendiente)</option>`);
            }
        });

        if (valorPrevio && $combo.find(`option[value="${valorPrevio}"]`).length > 0) {
            $combo.val(String(valorPrevio));
        } else if (serieManual !== null) {
            $combo.val(String(serieManual));
        }
    }

    function limpiarPanelLinea() {
        $('#detSerieOriginal').val('');
        $('#grupoDetSerie').addClass('d-none');
        $('#detSerie').val('');
        $('#detNombreSerie').val('');
        $('#detSubTipoDoc').val($('#SubTipoDoc').val());
        $('#detTipoSerie').val('');
        $('#selectSucursalSerie').val('');
        actualizarSucursalSerie();
        $('#detIniNumero').val('');
        $('#detSigNumero').val('');
        $('#detFinNumero').val('');
        $('#detCantDigitos').val('');
        $('#detManual').val('N');
        $('#detIniCadena').val('');
        $('#detFinCadena').val('');
        $('#detComentario').val('');
        serieOriginalEnEdicion = null;
        mostrarAuditoriaSerie('');
    }

    // Pie de auditoría de la serie abierta en el panel (solo existe al editar la numeración); vacío = oculto. Se fuerza
    // la consulta porque reabrir la misma serie después de guardarla no cambia data-id.
    function mostrarAuditoriaSerie(serie) {
        window.Auditoria?.refrescar($('#panelLineaDetalle [data-auditoria]').attr('data-id', serie));
    }

    $(document).on('click', '#btnNuevaLinea', function () {
        limpiarPanelLinea();
        $('#panelLineaDetalle').removeClass('d-none');
    });

    // El subtipo de documento del detalle siempre sigue al del encabezado y no se edita aquí;
    // además, la lista solo muestra las líneas de ese mismo subtipo.
    $(document).on('change', '#SubTipoDoc', function () {
        $('#detSubTipoDoc').val(this.value);
        pintarDetalle();
    });

    $(document).on('change', '#detTipoSerie', actualizarSucursalSerie);

    $(document).on('click', '#btnCancelarLinea', function () {
        $('#panelLineaDetalle').addClass('d-none');
    });

    $(document).on('click', '.btn-editar-linea', function () {
        const clave = $(this).data('clave');
        const lista = esEdicionDetalle() ? lineasRemotas : lineasLocales;
        const linea = esEdicionDetalle()
            ? lista.find(l => (l.serie ?? l.Serie) === clave)
            : lista.find(l => l._id === clave);
        if (!linea) return;

        limpiarPanelLinea();
        serieOriginalEnEdicion = clave;

        $('#detSerieOriginal').val(clave);
        $('#grupoDetSerie').removeClass('d-none');
        $('#detSerie').val(linea.serie ?? linea.Serie ?? clave);
        $('#detNombreSerie').val(linea.nombreSerie ?? linea.NombreSerie ?? '');
        $('#detSubTipoDoc').val($('#SubTipoDoc').val());
        $('#detTipoSerie').val(linea.tipoSerie ?? linea.TipoSerie ?? '');
        seleccionarSucursalSerie(linea.codSucursal ?? linea.CodSucursal ?? '', linea.nombreSucursal ?? linea.NombreSucursal);
        actualizarSucursalSerie();
        $('#detIniNumero').val(linea.iniNumero ?? linea.IniNumero ?? '');
        $('#detSigNumero').val(linea.sigNumero ?? linea.SigNumero ?? '');
        $('#detFinNumero').val(linea.finNumero ?? linea.FinNumero ?? '');
        $('#detCantDigitos').val(linea.cantDigitos ?? linea.CantDigitos ?? '');
        $('#detManual').val(linea.manual ?? linea.Manual ?? 'N');
        $('#detIniCadena').val(linea.iniCadena ?? linea.IniCadena ?? '');
        $('#detFinCadena').val(linea.finCadena ?? linea.FinCadena ?? '');
        $('#detComentario').val(linea.comentario ?? linea.Comentario ?? '');
        mostrarAuditoriaSerie(clave); // en edición la clave es el número de serie

        $('#panelLineaDetalle').removeClass('d-none');
    });

    $(document).on('click', '.btn-eliminar-linea', async function () {
        const clave = $(this).data('clave');

        const confirmado = await App.confirmarEliminar('Se eliminará la línea de detalle seleccionada.');
        if (!confirmado) return;

        if (esEdicionDetalle()) {
            const respuesta = await App.eliminar(`/NumeracionDocumento/EliminarLinea?serie=${clave}`);
            if (!respuesta.resultado) {
                App.mostrarError(respuesta.mensaje);
                return;
            }
            App.mostrarExito('Línea eliminada correctamente.');
            if (serieOriginalEnEdicion === clave) mostrarAuditoriaSerie(''); // la serie del panel ya no existe
            cargarDetalleRemoto();
        } else {
            lineasLocales = lineasLocales.filter(l => l._id !== clave);
            pintarDetalle();
        }
    });

    $(document).on('click', '#btnGuardarLinea', async function () {
        const datosForm = App.recolectarFormulario('#formLineaDetalle');
        // El select está deshabilitado (solo espejo del encabezado), así que no viaja en el
        // serializeArray del formulario -- hay que agregarlo a mano.
        datosForm.SubTipoDoc = $('#SubTipoDoc').val();

        if (!datosForm.SubTipoDoc) {
            App.mostrarError('Selecciona primero el subtipo de documento del encabezado.');
            return;
        }
        if (!datosForm.NombreSerie) {
            App.mostrarError('El nombre de la serie es requerido.');
            return;
        }

        if (esEdicionDetalle()) {
            // .data() convierte "2" en el número 2 y la API espera texto: sin String() la petición no se puede leer.
            const codigoObj = String($('#tblDetalleNumeracion').data('codigo-obj'));
            const esEdicionLinea = serieOriginalEnEdicion !== null;
            const url = esEdicionLinea
                ? `/NumeracionDocumento/EditarLinea?serie=${serieOriginalEnEdicion}`
                : '/NumeracionDocumento/CrearLinea';
            const datos = { ...datosForm, CodigoObj: codigoObj };

            const respuesta = await App.enviarJson(url, 'POST', datos);
            if (!respuesta.resultado) {
                App.mostrarError(respuesta.mensaje);
                return;
            }

            App.mostrarExito(esEdicionLinea ? 'Línea actualizada correctamente.' : 'Línea agregada correctamente.');
            $('#panelLineaDetalle').addClass('d-none');
            cargarDetalleRemoto();
        } else {
            if (serieOriginalEnEdicion !== null) {
                lineasLocales = lineasLocales.map(l => l._id === serieOriginalEnEdicion ? { ...datosForm, _id: l._id } : l);
            } else {
                lineasLocales.push({ ...datosForm, _id: proximoIdLocal++ });
            }

            $('#panelLineaDetalle').addClass('d-none');
            pintarDetalle();
        }
    });
});
