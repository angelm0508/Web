/**
 * Campo «Sucursal» de los formularios de documentos (parcial _SucursalDocumento).
 *  - Lista: GET /Sucursales/Selector (sucursales activas), una sola petición por página. Con una sola sucursal el campo
 *    queda oculto y el select conserva su valor (el servidor igual la resuelve sin preguntar).
 *  - Serie con sucursal: el <option> de la serie trae data-sucursal; entonces el select queda fijo en esa sucursal y
 *    deshabilitado. Serie compartida (data-sucursal vacío): se puede elegir cualquier sucursal activa.
 *  - Documento guardado (edición): el parcial trae un <input disabled data-sucursal-documento-fijo> con la sucursal del
 *    documento; el grupo se muestra solo si hay varias sucursales activas.
 *  - Avisa a los formularios con el evento 'sucursal-documento:cambio' en document ({ codigo }) cuando cambia la sucursal
 *    efectiva (para recargar el filtro de almacén). App.sucursalDocumento.actual() devuelve el código vigente.
 */
(function () {
    const SELECTOR = 'select[data-sucursal-documento]';
    const SELECTOR_FIJO = 'input[data-sucursal-documento-fijo]';
    const procesados = new WeakSet();
    let cargaLista = null;

    function cargarLista() {
        if (!cargaLista) {
            cargaLista = new Promise(resolve => {
                $.ajax({ url: '/Sucursales/Selector', dataType: 'json' })
                    .done(r => resolve(r && r.resultado && Array.isArray(r.dato) ? r.dato : null))
                    .fail(() => resolve(null));
            }).then(lista => { if (!lista) cargaLista = null; return lista; });
        }
        return cargaLista;
    }

    function serieDelFormulario($select) {
        return $select.closest('form, .modal-content, body').find('select[id^="selectSerie"], select#Serie').first();
    }

    function sucursalDeSerie($serie) {
        const v = $serie.find('option:selected').attr('data-sucursal');
        return v ? String(v) : '';
    }

    function avisar(codigo) {
        $(document).trigger('sucursal-documento:cambio', { codigo });
    }

    async function procesar(select) {
        if (procesados.has(select)) return;
        procesados.add(select);

        const $select = $(select);
        const $grupo = $select.closest('[data-grupo-sucursal-documento]');
        const lista = await cargarLista();
        if (!lista || lista.length === 0) return;

        const previo = String($select.data('valor') || '');
        $select.empty().append('<option value="">— Elige una sucursal —</option>');
        lista.forEach(s => $select.append($('<option>').val(s.codigo).text(s.nombre)));

        // Una sola sucursal activa: no se pregunta ni se muestra nada.
        if (lista.length === 1) {
            $select.val(lista[0].codigo);
            $grupo.addClass('d-none');
            avisar(lista[0].codigo);
            return;
        }
        $grupo.removeClass('d-none');

        const $serie = serieDelFormulario($select);
        // true mientras el valor del select viene de una serie con sucursal (no lo eligió el usuario).
        let valorDeSerie = false;
        function aplicarSerie() {
            const deSerie = sucursalDeSerie($serie);
            if (deSerie) {
                $select.val(deSerie).prop('disabled', true);
                valorDeSerie = true;
            } else {
                $select.prop('disabled', false);
                if (valorDeSerie) {
                    // Venía fijo por la serie anterior: se restaura la sucursal inicial (la del documento base) o queda vacío.
                    $select.val(previo || '');
                    valorDeSerie = false;
                } else if (!$select.val() && previo) {
                    $select.val(previo);
                }
            }
            avisar($select.val() || '');
        }

        if (previo) $select.val(previo);
        $serie.off('change.sucursal').on('change.sucursal', aplicarSerie);
        $select.off('change.sucursal').on('change.sucursal', () => avisar($select.val() || ''));
        aplicarSerie();
    }

    // Documento guardado: la sucursal es fija y solo se muestra (y solo si hay varias sucursales activas).
    async function procesarFijo(input) {
        if (procesados.has(input)) return;
        procesados.add(input);
        const lista = await cargarLista();
        if (lista && lista.length > 1) $(input).closest('[data-grupo-sucursal-documento]').removeClass('d-none');
    }

    function barrer() {
        document.querySelectorAll(SELECTOR).forEach(procesar);
        document.querySelectorAll(SELECTOR_FIJO).forEach(procesarFijo);
    }

    $(barrer);
    new MutationObserver(barrer).observe(document.documentElement, { childList: true, subtree: true });

    App.sucursalDocumento = {
        actual() {
            const s = document.querySelector(SELECTOR);
            if (s) return s.value || '';
            const fijo = document.querySelector(SELECTOR_FIJO);
            return fijo ? (fijo.getAttribute('data-sucursal-documento-fijo') || '') : '';
        }
    };
})();
