/** Opción del filtro para un número de días que llega desde la tarjeta del inicio. */
function etiquetaFiltroVencimiento(dias) {
    const n = Number(dias);
    if (n === 0) return 'Vencen hoy';
    return `Vencen en ${n} ${n === 1 ? 'día' : 'días'}`;
}

/** Distintivo de la columna de vencimiento; «por vencer» lo decide la API con los días de la empresa. */
function distintivoVencimiento(lote) {
    if (lote.vencido) return { clase: 'text-bg-danger', texto: 'Vencido' };
    return lote.avisoVencimiento === 'POR_VENCER' ? { clase: 'text-bg-warning', texto: `${lote.diasParaVencer} d` } : null;
}

if (typeof module !== 'undefined' && module.exports) {
    module.exports = { etiquetaFiltroVencimiento, distintivoVencimiento };
}

if (typeof jQuery !== 'undefined') jQuery(function () {
    const $ = jQuery;
    const permisosEl = document.getElementById('datosPermisosLotes');
    const permisos = permisosEl ? JSON.parse(permisosEl.textContent) : { actualizar: false };
    const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    const fecha = d => d ? String(d).substring(0, 10) : '';

    // Los filtros viajan como parámetros de la petición GET a /Lotes/ObtenerTodos.
    function aplicarFiltros(d) {
        const venc = $('#filtroVencimiento').val();
        d.articulo = ($('#filtroArticulo').val() || '').trim();
        d.estado = $('#filtroEstado').val() || '';
        d.vencidos = venc === 'vencidos';
        if (venc && venc !== 'vencidos') d.vencenEnDias = venc;
        else delete d.vencenEnDias;
        d.conExistencia = $('#filtroConExistencia').is(':checked');
    }

    // Filtro inicial desde la URL (tarjeta del inicio). Se lee con attr: data() convertiría «0» en el número 0.
    const $vencimiento = $('#filtroVencimiento');
    const inicial = $vencimiento.attr('data-vencimiento');
    if (inicial) {
        if (!$vencimiento.find(`option[value="${inicial}"]`).length) {
            $vencimiento.append($('<option>').val(inicial).text(etiquetaFiltroVencimiento(inicial)));
        }
        $vencimiento.val(inicial);
        $('#filtroConExistencia').prop('checked', true);
    }

    const tabla = $('#tblLotes').DataTable({
        ajax: { url: '/Lotes/ObtenerTodos', dataSrc: App.dataSrcTabla, data: aplicarFiltros },
        columns: [
            { data: 'codArticulo', render: d => esc(d) },
            { data: 'nombreArticulo', render: d => esc(d) },
            { data: 'codLote', render: d => esc(d) },
            { data: 'fechaAdmision', render: (d, t) => t === 'display' ? fecha(d) : (d || '') },
            { data: 'fechaFabricacion', render: (d, t) => t === 'display' ? fecha(d) : (d || '') },
            {
                data: 'fechaVencimiento',
                render: (d, t, f) => {
                    // Al ordenar, los lotes sin vencimiento quedan al final.
                    if (t !== 'display') return d || '9999-12-31';
                    if (!d) return '';
                    const distintivo = distintivoVencimiento(f);
                    return distintivo
                        ? `${esc(fecha(d))} <span class="badge ${distintivo.clase}">${esc(distintivo.texto)}</span>`
                        : esc(fecha(d));
                }
            },
            { data: 'existencia', className: 'text-end', render: (d, t) => t === 'display' ? Number(Number(d ?? 0).toFixed(6)).toLocaleString('en-US', { maximumFractionDigits: 6, useGrouping: false }) : d },
            {
                data: 'estado',
                render: d => d === 'B'
                    ? '<span class="badge text-bg-warning">Bloqueado</span>'
                    : '<span class="badge text-bg-success">Liberado</span>'
            },
            {
                data: null, orderable: false, className: 'text-end',
                render: (d, t, f) => `<button class="btn btn-sm btn-outline-primary btn-editar" data-articulo="${esc(f.codArticulo)}" data-lote="${esc(f.codLote)}" title="Abrir"><i class="fa-solid ${permisos.actualizar ? 'fa-pen' : 'fa-eye'}"></i></button>`
            }
        ],
        order: [[5, 'asc']],
        dom: App.domTablaFija,
        language: App.datatableEsEs
    });

    $('#filtroEstado, #filtroVencimiento, #filtroConExistencia').on('change', () => tabla.ajax.reload());
    let temporizador;
    $('#filtroArticulo').on('input', () => {
        clearTimeout(temporizador);
        temporizador = setTimeout(() => tabla.ajax.reload(), 300);
    });

    // Abre el lote en el modal (consulta o edición según el permiso). Usa GET: el lote puede llevar «/».
    $('#tblLotes').on('click', '.btn-editar', async function () {
        const $boton = $(this);
        try {
            const html = await $.get('/Lotes/FormularioEditar', { articulo: $boton.attr('data-articulo'), lote: $boton.attr('data-lote') });
            $('#contenidoModal').html(html);
            bootstrap.Modal.getOrCreateInstance(document.getElementById('modalFormulario')).show();
        } catch (e) {
            App.mostrarError('No se pudo abrir el lote.');
        }
    });

    $(document).on('click', '#btnGuardarLote', async function () {
        const $boton = $(this);
        const datos = {
            FechaFabricacion: $('#FechaFabricacion').val() || null,
            FechaVencimiento: $('#FechaVencimiento').val() || null,
            Estado: $('#formLote #Estado').val(),
            Notas: $('#Notas').val() || null
        };
        const url = `/Lotes/Editar?articulo=${encodeURIComponent($boton.attr('data-articulo'))}&lote=${encodeURIComponent($boton.attr('data-lote'))}`;

        $boton.prop('disabled', true);
        try {
            const respuesta = await App.enviarJson(url, 'POST', datos);
            if (!respuesta.resultado) {
                App.mostrarError(respuesta.mensaje || 'No se pudo guardar.');
                return;
            }
            bootstrap.Modal.getInstance(document.getElementById('modalFormulario')).hide();
            App.mostrarExito('Lote actualizado correctamente.');
            tabla.ajax.reload(null, false);
        } finally {
            $boton.prop('disabled', false);
        }
    });
});
