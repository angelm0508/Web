/**
 * Pie de auditoría: rellena solo cualquier <div data-auditoria="recurso" data-id="id"> (parcial _Auditoria), esté en
 * la página desde el principio o llegue dentro de un formulario cargado por AJAX. En un formulario fijo que JavaScript
 * rellena basta con cambiar el atributo (.attr('data-id', ...), no .data()): se vuelve a consultar, y con data-id vacío
 * (registro nuevo) el pie queda oculto.
 * Si la pantalla guarda y sigue abierta (o reabre el mismo registro sin recargar el pie), data-id no cambia: hay que
 * pedir la consulta con window.Auditoria.refrescar(pie o contenedor).
 * El permiso lo aplica la API: sin datos (sin permiso, sin registro, sin conexión) el pie se oculta sin mostrar error.
 */
(function () {
    const SELECTOR = '[data-auditoria]';

    // Consulta vigente de cada elemento. Una respuesta solo se escribe si sigue siendo la vigente: así nunca se ve el
    // dato de un registro anterior, aunque su respuesta llegue tarde.
    const consultas = new WeakMap();

    // La API envía la hora local del servidor sin zona (y con hasta 7 decimales): se toma del texto, sin pasar por Date.
    function formatearFecha(valor) {
        const partes = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/.exec(valor || '');
        return partes ? `${partes[3]}/${partes[2]}/${partes[1]} ${partes[4]}:${partes[5]}` : '';
    }

    /** <span> con "Creado por X el dd/MM/yyyy HH:mm" (el nombre como title), o null si no hay ningún dato. */
    function armarParte(accion, codigo, nombre, fecha) {
        const cuando = formatearFecha(fecha);
        if (!codigo && !cuando) return null;
        const parte = document.createElement('span');
        parte.textContent = accion + (codigo ? ` por ${codigo}` : '') + (cuando ? ` el ${cuando}` : '');
        if (codigo && nombre) parte.title = nombre;
        return parte;
    }

    function pintar(elemento, dato) {
        const partes = [
            armarParte('Creado', dato.creadoPorCodigo, dato.creadoPorNombre, dato.fechaCreacion),
            armarParte('Última actualización', dato.actualizadoPorCodigo, dato.actualizadoPorNombre, dato.fechaActualizacion)
        ].filter(Boolean);

        if (partes.length === 0) {
            elemento.textContent = 'Sin información de auditoría';
        } else {
            elemento.replaceChildren(...partes.flatMap((parte, i) => i === 0 ? [parte] : [' · ', parte]));
        }
        elemento.hidden = false;
    }

    function revisar(elemento) {
        const recurso = elemento.getAttribute('data-auditoria');
        const id = elemento.getAttribute('data-id') || '';
        const clave = JSON.stringify([recurso, id]);
        const anterior = consultas.get(elemento);
        if (anterior && anterior.clave === clave) return; // ya procesado

        const consulta = { clave };
        consultas.set(elemento, consulta);
        elemento.hidden = true;
        elemento.replaceChildren();
        if (!recurso || !id) return;

        // $.ajax marca la petición como AJAX: con la sesión vencida la Web responde 401 en vez de redirigir al login.
        $.ajax({ url: `/Auditoria/${encodeURIComponent(recurso)}/${encodeURIComponent(id)}`, dataType: 'json' })
            .done(function (respuesta) {
                if (consultas.get(elemento) !== consulta) return;
                if (respuesta && respuesta.resultado && respuesta.dato) pintar(elemento, respuesta.dato);
            });
    }

    function revisarTodos() {
        document.querySelectorAll(SELECTOR).forEach(revisar);
    }

    /**
     * Vuelve a consultar aunque el registro sea el mismo. Recibe el pie o un contenedor que lo tenga dentro (elemento
     * del DOM o jQuery); sin argumento, todos los de la página.
     */
    function refrescar(objetivo) {
        let raices = [document.body];
        if (objetivo) raices = objetivo.jquery ? objetivo.toArray() : [objetivo];
        raices.forEach(raiz => {
            const pies = Array.from(raiz.querySelectorAll(SELECTOR));
            if (raiz.matches(SELECTOR)) pies.push(raiz);
            pies.forEach(pie => {
                consultas.delete(pie); // olvida la consulta anterior: su respuesta, si aún no llegó, ya no se pinta
                revisar(pie);
            });
        });
    }

    window.Auditoria = { refrescar };

    new MutationObserver(revisarTodos).observe(document.body, {
        childList: true,
        subtree: true,
        attributes: true,
        attributeFilter: ['data-auditoria', 'data-id']
    });
    revisarTodos();
})();
