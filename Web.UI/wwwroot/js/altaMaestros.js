// Alta rápida de catálogos desde el formulario de artículo (botones «+» junto a sus listas).
// Reutiliza el formulario y el guardado de cada catálogo: su script avisa con «maestro:creado».
$(function () {
    const URLS = {
        fabricante: '/Fabricantes/FormularioCrear',
        grupo: '/GruposArticulo/FormularioCrear',
        grupoMedida: '/GruposUnidadMedida/FormularioCrear'
    };
    const VENTANA = '#modalAltaMaestro';
    let destino = null; // { maestro, $boton, $select }

    $(document).on('click', '.btn-alta-maestro', async function () {
        const $boton = $(this);
        const maestro = $boton.data('maestro');
        let html;
        try {
            html = await $.get(URLS[maestro]);
        } catch {
            App.mostrarError('No se pudo abrir el formulario.');
            return;
        }
        destino = { maestro, $boton, $select: $boton.closest('.input-group').find('select') };

        const $contenido = $('#contenidoAltaMaestro');
        $contenido.html(html);
        // El artículo ya tiene campos "Nombre" y "Codigo": se renombran los ids de la ventana para que no choquen.
        ['Nombre', 'Codigo'].forEach(id => {
            $contenido.find(`[id="${id}"]`).attr('id', `alta${id}`);
            $contenido.find(`label[for="${id}"]`).attr('for', `alta${id}`);
        });
        bootstrap.Modal.getOrCreateInstance(VENTANA).show();
    });

    $(document).on('maestro:creado', function (evento, creado) {
        if (!destino || destino.maestro !== creado.maestro) return;
        destino.$select.append(new Option(creado.nombre, creado.valor, true, true)).trigger('change');
    });

    // Enter en un formulario de la ventana lo enviaría de forma nativa y recargaría la página (se perdería el artículo).
    $(document).on('submit', `${VENTANA} form`, function (e) {
        e.preventDefault();
        if (this.id === 'formLineaDetalle') $('#btnGuardarLinea').trigger('click');
        else $(`${VENTANA} .modal-footer .btn-primary`).trigger('click');
    });

    $(document).on('hidden.bs.modal', VENTANA, function () {
        $('#contenidoAltaMaestro').html('');
        // Al editar queda abierta la ventana del artículo: Bootstrap habría dejado la página como si no hubiera ninguna.
        if ($('.modal.show').length) $('body').addClass('modal-open');
        destino?.$boton.trigger('focus');
    });
});
