/**
 * Campo «Empleado» de los formularios de documentos: procesa una sola vez cada <select data-empleado-documento> del parcial
 * _EmpleadoDocumento, esté en la página desde el principio o llegue dentro de un formulario cargado por AJAX.
 *  - Lista: GET /Empleados/Selector (empleados activos), una sola petición por página. Si el empleado guardado en el
 *    documento ya no está activo se conserva como opción (con la marca «inactivo»). Si la carga falla, el select queda
 *    con lo que trajo el servidor y el formulario sigue funcionando.
 *  - Al crear (data-edicion="false") sin valor previo: preselecciona el empleado del usuario (GET /Empleados/Actual).
 *    En «Copiar a» el valor llega del borrador (data-valor) y no se toca. Al crear el select lleva name="CodigoEmpleado"
 *    y viaja con App.recolectarFormulario como el resto de los campos.
 *  - Al consultar/editar: el servidor deja el select deshabilitado si el documento está cancelado o cerrado o falta el
 *    permiso Actualizar (no se agrega nada). Si no, se agrega «Guardar empleado» (deshabilitado hasta que cambie la
 *    selección), que hace PUT /DocumentoEmpleado/{tipo}/{entry} con { codigoEmpleado } (null quita al empleado: nunca
 *    se envía el cuerpo vacío, la API lo rechaza), muestra el mensaje de la API y refresca el pie de auditoría. Ese
 *    select no tiene name: el empleado nunca viaja en el payload de edición del documento.
 */
(function () {
    const SELECTOR = 'select[data-empleado-documento]';
    const TEXTO_SIN_EMPLEADO = '— Sin empleado —';

    // Los select ya procesados (cada formulario se procesa una sola vez, aunque el observador se dispare muchas veces).
    const procesados = new WeakSet();

    // Una sola petición por página: la promesa queda en caché (una carga fallida no se guarda, para reintentar en el
    // siguiente formulario).
    let cargaSelector = null;
    let cargaActual = null;

    // $.ajax marca la petición como AJAX: con la sesión vencida la Web responde 401 en vez de redirigir al login.
    function pedir(url) {
        return new Promise(resolve => {
            $.ajax({ url, dataType: 'json' })
                .done(respuesta => resolve(respuesta && respuesta.resultado ? { dato: respuesta.dato } : null))
                .fail(() => resolve(null));
        });
    }

    /** Lista de {codigo, nombreCompleto} de los empleados activos, o null si no se pudo cargar. */
    function cargarSelector() {
        if (!cargaSelector) {
            cargaSelector = pedir('/Empleados/Selector').then(r => {
                const lista = r && Array.isArray(r.dato) ? r.dato : null;
                if (!lista) cargaSelector = null;
                return lista;
            });
        }
        return cargaSelector;
    }

    /** {codigo, nombreCompleto} del empleado del usuario actual, o null si no tiene (o no se pudo consultar). */
    function cargarActual() {
        if (!cargaActual) {
            cargaActual = pedir('/Empleados/Actual').then(r => {
                if (!r) cargaActual = null;
                return r && r.dato ? r.dato : null;
            });
        }
        return cargaActual;
    }

    function crearOpcion(valor, texto) {
        const opcion = document.createElement('option');
        opcion.value = valor;
        opcion.textContent = texto;
        return opcion;
    }

    function armarOpciones(select, lista) {
        const valorGuardado = select.dataset.valor || '';
        const seleccionado = select.value;
        const opcionGuardada = Array.from(select.options).find(o => o.value === valorGuardado && valorGuardado !== '');

        const opciones = [crearOpcion('', TEXTO_SIN_EMPLEADO)];
        lista.forEach(e => opciones.push(crearOpcion(e.codigo, e.nombreCompleto || e.codigo)));

        // El empleado guardado ya no está activo: se conserva visible como opción actual, marcado como inactivo.
        if (valorGuardado && !lista.some(e => e.codigo === valorGuardado)) {
            const nombre = opcionGuardada ? opcionGuardada.textContent : valorGuardado;
            opciones.push(crearOpcion(valorGuardado, `${nombre} (inactivo)`));
        }

        select.replaceChildren(...opciones);
        select.value = seleccionado;
        if (select.value !== seleccionado) select.value = valorGuardado; // el valor ya no existe: vuelve al guardado
    }

    function agregarBotonGuardar(select) {
        const tipo = select.dataset.empleadoDocumento;
        const entry = select.dataset.entry;
        if (!tipo || !entry) return;

        const boton = document.createElement('button');
        boton.type = 'button';
        boton.className = 'btn btn-sm btn-outline-primary mt-2';
        boton.disabled = true;
        const icono = document.createElement('i');
        icono.className = 'fa-solid fa-floppy-disk me-1';
        boton.append(icono, 'Guardar empleado');
        select.insertAdjacentElement('afterend', boton);

        const huboCambio = () => select.value !== (select.dataset.valor || '');
        select.addEventListener('change', () => { boton.disabled = !huboCambio(); });

        boton.addEventListener('click', async function () {
            const nuevo = select.value;
            boton.disabled = true;
            select.disabled = true;
            const respuesta = await App.enviarJson(
                `/DocumentoEmpleado/${encodeURIComponent(tipo)}/${encodeURIComponent(entry)}`,
                'PUT',
                { codigoEmpleado: nuevo || null });
            select.disabled = false;

            if (respuesta && respuesta.resultado) {
                select.dataset.valor = nuevo;
                boton.disabled = !huboCambio();
                App.mostrarExito(respuesta.mensaje || 'Empleado actualizado correctamente.');
                window.Auditoria?.refrescar(select.closest('.modal-content') ?? document.body);
            } else {
                boton.disabled = !huboCambio();
                App.mostrarError((respuesta && respuesta.mensaje) || 'No se pudo actualizar el empleado.');
            }
        });
    }

    async function procesar(select) {
        if (procesados.has(select)) return;
        procesados.add(select);

        const esEdicion = select.dataset.edicion === 'true';
        if (esEdicion && select.disabled) return; // cancelado, cerrado o sin permiso: queda la opción guardada, solo lectura

        if (esEdicion) agregarBotonGuardar(select);

        const lista = await cargarSelector();
        if (!lista || !select.isConnected) return;
        armarOpciones(select, lista);

        // Al crear sin empleado previo (alta normal): el empleado del usuario, si el usuario no eligió otro mientras tanto.
        if (!esEdicion && !select.dataset.valor) {
            const actual = await cargarActual();
            if (actual && select.isConnected && select.value === ''
                && Array.from(select.options).some(o => o.value === actual.codigo)) {
                select.value = actual.codigo;
            }
        }
    }

    function revisarTodos() {
        document.querySelectorAll(SELECTOR).forEach(select => { procesar(select); });
    }

    new MutationObserver(revisarTodos).observe(document.body, { childList: true, subtree: true });
    revisarTodos();
})();
