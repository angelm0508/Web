// Lotes de una línea de documento (inventario, compras, ventas, devolución del cliente y POS): lógica pura + ventana de captura.
(function (raiz) {
    'use strict';

    const MAX_CODIGO = 36;
    const redondear = n => Number(Number(n).toFixed(6));
    const numero = v => redondear(Number(v) || 0);
    const dia = v => v ? String(v).substring(0, 10) : '';

    function normalizarCodigo(texto) {
        return String(texto ?? '').trim().toUpperCase();
    }

    function resumen(lotes) {
        return (lotes ?? []).map(l => `${l.codLote ?? l.CodLote} ×${numero(l.cantidad ?? l.Cantidad)}`).join(', ');
    }

    function sumar(lotes) {
        return redondear((lotes ?? []).reduce((t, l) => t + numero(l.cantidad ?? l.Cantidad), 0));
    }

    function validarFilas(filas, cantidadBase, exigirDatos) {
        if (exigirDatos && (!filas || filas.length === 0))
            return 'Indica al menos un lote.';
        const vistos = new Set();
        for (const fila of filas ?? []) {
            const codigo = normalizarCodigo(fila.codLote);
            if (exigirDatos && !codigo) return 'Cada lote necesita su número de lote.';
            if (codigo.length > MAX_CODIGO) return `El número de lote no puede pasar de ${MAX_CODIGO} caracteres.`;
            if (!(numero(fila.cantidad) > 0)) return 'La cantidad de cada lote debe ser mayor que cero.';
            if (vistos.has(codigo)) return `El lote ${codigo} está repetido.`;
            vistos.add(codigo);
            if (fila.fechaFabricacion && fila.fechaVencimiento && fila.fechaVencimiento < fila.fechaFabricacion)
                return `El lote ${codigo}: el vencimiento no puede ser anterior a la fabricación.`;
        }
        if ((filas ?? []).length > 0 && sumar(filas) !== numero(cantidadBase))
            return `La suma de los lotes (${sumar(filas)}) debe ser igual a la cantidad de la línea (${numero(cantidadBase)}).`;
        return null;
    }

    /** facturaBase: solo en la devolución del cliente; con ella se puede no indicar lotes (entran los de la venta). */
    function validarEntrada(filas, cantidadBase, facturaBase) {
        if (facturaBase && (filas ?? []).length === 0) return null;
        return validarFilas(filas, cantidadBase, true);
    }
    const validarSalida = (filas, cantidadBase) => validarFilas(filas, cantidadBase, false);

    /** Mensaje del primer lote del que se saca más de lo que hay, o null. */
    function validarDisponible(filas) {
        const excedido = (filas ?? []).find(f => numero(f.cantidad) > numero(f.disponible));
        return excedido
            ? `El lote ${excedido.codLote} no tiene existencias suficientes (disponible ${numero(excedido.disponible)}, requerido ${numero(excedido.cantidad)}).`
            : null;
    }

    /** El lote ya registrado con ese número, o null. */
    function buscarExistente(codigo, existentes) {
        const buscado = normalizarCodigo(codigo);
        if (!buscado) return null;
        return (existentes ?? []).find(e => normalizarCodigo(e.codLote) === buscado) ?? null;
    }

    /** Identifica para qué artículo, almacén, cantidad (y factura base, en la devolución del cliente) se eligieron los lotes:
     *  si la firma cambia, dejan de valer. */
    function firmaLinea(articulo, almacen, cantidadBase, facturaBase) {
        return JSON.stringify([String(articulo ?? ''), String(almacen ?? ''), numero(cantidadBase), numero(facturaBase)]);
    }

    /** Suma a cada lote disponible lo que la línea guardada ya tiene de él («retenido»); un lote que la línea agotó no viene
     *  en los disponibles y se agrega. `hoy` (aaaa-mm-dd) solo sirve para marcar como vencidos a estos últimos. */
    function sumarRetenidos(disponibles, retenidos, hoy) {
        const lista = (disponibles ?? []).map(d => ({ ...d }));
        for (const r of retenidos ?? []) {
            const codigo = r.codLote ?? r.CodLote;
            const cantidad = numero(r.cantidad ?? r.Cantidad);
            let lote = buscarExistente(codigo, lista);
            if (!lote) {
                const vence = dia(r.fechaVencimiento ?? r.FechaVencimiento);
                const vencido = vence !== '' && vence < hoy;
                lote = {
                    codLote: codigo, disponible: 0, fechaFabricacion: r.fechaFabricacion ?? r.FechaFabricacion ?? null,
                    fechaVencimiento: vence || null, vencido, ...(vencido ? { avisoVencimiento: 'VENCIDO' } : {})
                };
                lista.push(lote);
            }
            lote.disponible = redondear(numero(lote.disponible) + cantidad);
            lote.retenido = redondear(numero(lote.retenido) + cantidad);
        }
        return lista;
    }

    /** Lo que la API conserva de una línea guardada para esa cantidad: primero lo que vence antes; sin fecha, al final. */
    function repartoRetenido(retenidos, cantidad) {
        const orden = r => dia(r.fechaVencimiento ?? r.FechaVencimiento) || '9999-99-99';
        const reparto = [];
        let falta = numero(cantidad);
        for (const r of [...(retenidos ?? [])].sort((a, b) => orden(a).localeCompare(orden(b))
            || String(a.codLote ?? a.CodLote).localeCompare(String(b.codLote ?? b.CodLote)))) {
            if (falta <= 0) break;
            const toma = Math.min(numero(r.cantidad ?? r.Cantidad), falta);
            reparto.push({ codLote: r.codLote ?? r.CodLote, cantidad: toma });
            falta = redondear(falta - toma);
        }
        return reparto;
    }

    function unirLotes(base, extra) {
        const union = (base ?? []).map(l => ({ ...l }));
        for (const l of extra ?? []) {
            const igual = buscarExistente(l.codLote, union);
            if (igual) igual.cantidad = redondear(numero(igual.cantidad) + numero(l.cantidad));
            else union.push({ ...l });
        }
        return union;
    }

    /** Una fila por lote disponible con lo ya elegido; los que no se pueden sacar quedan inactivos y sin cantidad.
     *  En una devolución al proveedor se puede sacar cualquiera (vencidos y bloqueados salen marcados). Lo retenido por la
     *  línea (ver sumarRetenidos) se puede conservar aunque el lote esté vencido o bloqueado, pero no sacar más. */
    function filasSalida(disponibles, elegidos, puedeForzarVencidos, esDevolucion) {
        return (disponibles ?? []).map(d => {
            const vencido = Boolean(d.vencido);
            const bloqueado = d.estado === 'B';
            const restringido = !esDevolucion && (bloqueado || (vencido && !puedeForzarVencidos));
            const retenido = numero(d.retenido);
            const inactivo = restringido && !(retenido > 0);
            const elegido = inactivo ? null : buscarExistente(d.codLote, elegidos);
            return {
                codLote: d.codLote, disponible: restringido && retenido > 0 ? retenido : d.disponible,
                cantidad: elegido ? elegido.cantidad : '',
                fechaFabricacion: dia(d.fechaFabricacion), fechaVencimiento: dia(d.fechaVencimiento),
                vencido, bloqueado, inactivo
            };
        });
    }

    /** Identifica las filas elegidas sin importar el orden; las fechas de un lote ya registrado son las suyas. */
    function firmaFilas(filas, existentes) {
        return JSON.stringify((filas ?? []).map(f => {
            const fechas = buscarExistente(f.codLote, existentes) ?? f;
            return JSON.stringify([normalizarCodigo(f.codLote), numero(f.cantidad), dia(fechas.fechaFabricacion), dia(fechas.fechaVencimiento)]);
        }).sort());
    }

    /** Frases de aviso de los lotes vencidos o por vencer de una salida: los elegidos (se buscan en los disponibles) o, sin
     *  elegidos, los de la propuesta. El aviso nunca bloquea. */
    function textoAviso(elegidos, propuesta, disponibles) {
        const porCodigo = new Map((disponibles ?? []).map(l => [normalizarCodigo(l.codLote), l]));
        const origen = elegidos && elegidos.length > 0
            ? elegidos.map(e => porCodigo.get(normalizarCodigo(e.codLote ?? e.CodLote))).filter(Boolean)
            : propuesta ?? [];
        return origen.filter(l => l.avisoVencimiento).map(l => {
            const codigo = l.codLote;
            if (l.avisoVencimiento === 'VENCIDO') return `Lote ${codigo} está vencido`;
            if (l.diasParaVencer === 0) return `Lote ${codigo} vence hoy`;
            if (l.diasParaVencer === 1) return `Lote ${codigo} vence mañana`;
            return `Lote ${codigo} vence en ${l.diasParaVencer} días`;
        });
    }

    const api = {
        normalizarCodigo, resumen, sumar, validarEntrada, validarSalida, validarDisponible, buscarExistente, firmaLinea, filasSalida,
        textoAviso, sumarRetenidos, repartoRetenido, unirLotes
    };
    raiz.LotesLinea = api;
    if (typeof module !== 'undefined' && module.exports) module.exports = api;

    // --- Interfaz (solo en el navegador) ---
    // App se declara con `const` en site.js: es global, pero NO es propiedad de window, así que window.App no sirve para detectarlo.
    if (typeof window === 'undefined' || typeof App === 'undefined') return;

    const escapar = t => String(t ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    const filaVacia = () => ({ codLote: '', cantidad: '', fechaFabricacion: '', fechaVencimiento: '', notas: '' });

    /**
     * Ventana para ver o capturar los lotes de UNA línea. Se dibuja dentro del .modal del formulario, como App.selectorLista.
     * opciones: { modal, titulo, modo: 'entrada' | 'salida' | 'lectura', cantidadBase, codigoBase (texto de la unidad base),
     *             lotes: los actuales de la línea, disponibles: solo salida (GET Disponibles),
     *             existentes: solo entrada, lotes ya registrados del artículo (sugerencias; fijan sus fechas),
     *             puedeForzarVencidos: bool (permiso SalidaLoteVencido), aviso: texto inicial de advertencia (opcional),
     *             devolucion: solo salida, devolución al proveedor (permite sacar vencidos y bloqueados),
     *             devolucionCliente: solo entrada, devolución del cliente (admite lotes bloqueados y vencidos),
     *             facturaBase: solo con devolucionCliente; con ella la ventana se puede aceptar sin lotes,
     *             devolverFoco: jQuery del botón que la abrió, onAceptar: lotes => void }
     * Entrada: filas editables número / fabricación / vencimiento / cantidad, con «Agregar lote».
     * Salida: una fila por lote disponible con su cantidad a sacar; vencidos y bloqueados salen marcados.
     * Lectura: solo muestra los lotes de la línea ya guardada.
     */
    App.ventanaLotes = function (opciones) {
        const $modal = opciones.modal;
        if (!$modal || $modal.length === 0 || $modal.children('.selector-socios').length > 0) return;
        const modo = opciones.modo;
        const editable = modo !== 'lectura';
        const existentes = opciones.existentes ?? [];
        let filas = (opciones.lotes ?? []).map(l => ({
            codLote: l.codLote ?? l.CodLote, cantidad: l.cantidad ?? l.Cantidad,
            fechaFabricacion: dia(l.fechaFabricacion ?? l.FechaFabricacion), fechaVencimiento: dia(l.fechaVencimiento ?? l.FechaVencimiento),
            notas: l.notas ?? l.Notas ?? ''
        }));
        if (modo === 'entrada') {
            if (filas.length === 0) filas.push(filaVacia());
            filas.forEach(fijarFechas);
        }
        if (modo === 'salida') filas = filasSalida(opciones.disponibles, filas, opciones.puedeForzarVencidos, opciones.devolucion);

        const $capa = $(`
            <div class="selector-socios ventana-lotes" role="dialog" aria-modal="true" aria-label="${escapar(opciones.titulo)}" tabindex="-1">
                <div class="selector-socios__panel modal-content">
                    <div class="modal-header">
                        <h5 class="modal-title">${escapar(opciones.titulo)}</h5>
                        <button type="button" class="btn-close" data-accion="cancelar" aria-label="Cerrar"></button>
                    </div>
                    <div class="modal-body">
                        <div class="table-responsive selector-socios__tabla">
                            <table class="table table-sm align-middle mb-0"><thead></thead><tbody></tbody></table>
                        </div>
                        <datalist id="ventanaLotesExistentes">${existentes.map(e => `<option value="${escapar(e.codLote)}"></option>`).join('')}</datalist>
                        <div class="form-text mt-2" data-zona="contador" aria-live="polite"></div>
                        <div class="text-danger small mt-1" data-zona="error" role="alert"></div>
                    </div>
                    <div class="modal-footer">
                        ${modo === 'entrada' ? '<button type="button" class="btn btn-outline-secondary me-auto" data-accion="agregar"><i class="fa-solid fa-plus me-1"></i>Agregar lote</button>' : ''}
                        <button type="button" class="btn btn-secondary" data-accion="cancelar">${editable ? 'Cancelar' : 'Cerrar'}</button>
                        ${editable ? '<button type="button" class="btn btn-primary" data-accion="aceptar">Aceptar</button>' : ''}
                    </div>
                </div>
            </div>`);
        const $cuerpo = $capa.find('tbody');
        const $contador = $capa.find('[data-zona="contador"]');
        const $error = $capa.find('[data-zona="error"]').text(opciones.aviso ?? '');

        // Un lote que ya existe trae sus fechas y no se pueden cambiar; al escribir otro número se liberan.
        function fijarFechas(fila) {
            const existente = buscarExistente(fila.codLote, existentes);
            if (existente) {
                fila.fechaFabricacion = dia(existente.fechaFabricacion);
                fila.fechaVencimiento = dia(existente.fechaVencimiento);
            } else if (fila.fijo) {
                fila.fechaFabricacion = '';
                fila.fechaVencimiento = '';
            }
            fila.fijo = Boolean(existente);
        }

        function pintarContador() {
            const asignado = `Asignado ${sumar(filas)} de ${numero(opciones.cantidadBase)} ${opciones.codigoBase ?? ''}`.trim();
            const sinIndicar = opciones.facturaBase ? '. Si no indicas lotes, entran a los lotes de la venta.' : '';
            const ayuda = opciones.devolucion
                ? '. Si dejas todo vacío, el sistema propone primero los lotes de la compra y luego por vencimiento.'
                : '. Si dejas todo vacío, el sistema propone los lotes por vencimiento.';
            $contador.text(asignado + (modo === 'salida' ? ayuda : sinIndicar));
        }

        function filaSalidaHtml(f, i) {
            const marca = (f.bloqueado ? '<span class="badge text-bg-warning me-1">Bloqueado</span>' : '')
                + (f.vencido ? '<span class="badge text-bg-danger">Vencido</span>' : '');
            return `<tr data-i="${i}" class="${f.inactivo ? 'text-muted' : ''}">
                <td>${escapar(f.codLote)}</td>
                <td>${escapar(f.fechaVencimiento)}</td>
                <td class="text-end">${numero(f.disponible)}</td>
                <td class="text-end"><input type="number" step="any" min="0" class="form-control form-control-sm text-end d-inline-block" style="max-width: 8rem" data-campo="cantidad" aria-label="Cantidad a sacar del lote ${escapar(f.codLote)}" value="${f.cantidad === '' ? '' : numero(f.cantidad)}" ${f.inactivo ? 'disabled' : ''} /></td>
                <td>${marca}</td>
            </tr>`;
        }

        function filaEntradaHtml(f, i) {
            const fecha = (campo, etiqueta) => `<input type="date" class="form-control form-control-sm" data-campo="${campo}" aria-label="${etiqueta}" value="${escapar(f[campo])}" ${f.fijo ? 'disabled' : ''} />`;
            return `<tr data-i="${i}">
                <td><input type="text" class="form-control form-control-sm" maxlength="${MAX_CODIGO}" list="ventanaLotesExistentes" autocomplete="off" data-campo="codLote" aria-label="Número de lote" value="${escapar(f.codLote)}" /></td>
                <td>${fecha('fechaFabricacion', 'Fecha de fabricación')}</td>
                <td>${fecha('fechaVencimiento', 'Fecha de vencimiento')}</td>
                <td><input type="number" step="any" min="0" class="form-control form-control-sm text-end" data-campo="cantidad" aria-label="Cantidad del lote" value="${f.cantidad === '' ? '' : numero(f.cantidad)}" /></td>
                <td class="text-end"><button type="button" class="btn btn-sm btn-outline-danger" data-accion="quitar" title="Quitar lote" aria-label="Quitar lote"><i class="fa-solid fa-trash"></i></button></td>
            </tr>`;
        }

        const filaLecturaHtml = f => `<tr>
                <td>${escapar(f.codLote)}</td>
                <td>${escapar(f.fechaFabricacion)}</td>
                <td>${escapar(f.fechaVencimiento)}</td>
                <td class="text-end">${numero(f.cantidad)}</td>
            </tr>`;

        function pintar() {
            $capa.find('thead').html(modo === 'salida'
                ? '<tr><th>Lote</th><th>Vence</th><th class="text-end">Disponible</th><th class="text-end">Sacar</th><th></th></tr>'
                : `<tr><th>Número de lote</th><th>Fabricación</th><th>Vencimiento</th><th class="text-end">Cantidad</th>${modo === 'entrada' ? '<th></th>' : ''}</tr>`);
            if (modo === 'salida' && filas.length === 0)
                $cuerpo.html('<tr><td colspan="5" class="text-center text-muted">No hay lotes con existencia en este almacén.</td></tr>');
            else
                $cuerpo.html(filas.map(modo === 'salida' ? filaSalidaHtml : modo === 'entrada' ? filaEntradaHtml : filaLecturaHtml).join(''));
            pintarContador();
        }

        function cerrar(devolverFoco = true) {
            $modal.off('hide.bs.modal.ventanaLotes');
            $capa.remove();
            if (devolverFoco && opciones.devolverFoco) opciones.devolverFoco[0]?.focus();
        }

        function validar(elegidos) {
            if (modo === 'salida') return validarSalida(elegidos, opciones.cantidadBase) ?? validarDisponible(filas);
            // Lo que devuelve el cliente puede volver a un lote bloqueado o vencido.
            const bloqueado = !opciones.devolucionCliente && elegidos.find(l => buscarExistente(l.codLote, existentes)?.estado === 'B');
            if (bloqueado) return `El lote ${bloqueado.codLote} está bloqueado.`;
            return validarEntrada(elegidos, opciones.cantidadBase, opciones.facturaBase);
        }

        function aceptar() {
            const elegidos = filas
                // Con factura base, una fila sin tocar no cuenta: aceptar así deja el reparto automático.
                .filter(f => modo === 'entrada'
                    ? !opciones.facturaBase || normalizarCodigo(f.codLote) !== '' || numero(f.cantidad) !== 0
                    : numero(f.cantidad) !== 0)
                .map(f => ({
                    codLote: normalizarCodigo(f.codLote), cantidad: numero(f.cantidad),
                    fechaFabricacion: f.fechaFabricacion || null, fechaVencimiento: f.fechaVencimiento || null, notas: f.notas || null
                }));
            const mensaje = validar(elegidos);
            if (mensaje) { $error.text(mensaje); return; }
            cerrar();
            opciones.onAceptar(elegidos);
        }

        const filaDe = elemento => filas[Number($(elemento).closest('tr').data('i'))];

        $capa.on('input change', '[data-campo]', function () {
            const fila = filaDe(this);
            if (!fila) return;
            fila[$(this).data('campo')] = $(this).val();
            $error.text('');
            pintarContador();
        });
        // Al terminar de escribir o elegir el número (no en cada tecla: «L-1» es el comienzo de «L-10»).
        $capa.on('change', '[data-campo="codLote"]', function () {
            const fila = filaDe(this);
            if (!fila) return;
            fijarFechas(fila);
            const $fila = $(this).closest('tr');
            ['fechaFabricacion', 'fechaVencimiento'].forEach(campo =>
                $fila.find(`[data-campo="${campo}"]`).val(fila[campo]).prop('disabled', fila.fijo));
        });
        $capa.on('click', '[data-accion="agregar"]', () => {
            filas.push(filaVacia());
            pintar();
            $cuerpo.find('[data-campo="codLote"]').last().trigger('focus');
        });
        $capa.on('click', '[data-accion="quitar"]', function () {
            filas.splice(Number($(this).closest('tr').data('i')), 1);
            pintar();
            $capa.trigger('focus');
        });
        $capa.on('click', '[data-accion="cancelar"]', () => cerrar());
        $capa.on('click', '[data-accion="aceptar"]', aceptar);
        $capa.on('keydown', function (e) {
            if (e.key === 'Escape') {
                e.preventDefault();
                e.stopPropagation(); // que el Esc no cierre también el formulario
                cerrar();
            } else if (e.key === 'Tab') {
                // El foco no sale de la ventana: de la última pieza salta a la primera y viceversa.
                const $enfocables = $capa.find('input:not(:disabled), button:not(:disabled)');
                const primero = $enfocables.first()[0];
                const ultimo = $enfocables.last()[0];
                if (e.shiftKey ? (e.target === primero || e.target === $capa[0]) : e.target === ultimo) {
                    e.preventDefault();
                    (e.shiftKey ? ultimo : primero).focus();
                }
            }
        });
        if ($modal.is('.modal')) $modal.on('hide.bs.modal.ventanaLotes', () => cerrar(false));

        $modal.append($capa);
        pintar();
        $capa.trigger('focus');
    };

    /**
     * Lotes de la línea en captura de un documento: el botón «Lotes» del panel (#detLotesGrupo, #btnLotesLinea, #detLotesTexto),
     * su ventana, la validación al guardar la línea y el resumen de la tabla. Se crea una vez por pantalla.
     * opciones: { modo: 'entrada' | 'salida', tabla: selector de la tabla del detalle,
     *             campoAlmacen: selector del campo oculto con el almacén, propiedadAlmacen: su propiedad en la línea,
     *             cantidadBase: () => cantidad de la línea en unidad base, lineas: () => líneas que muestra la tabla,
     *             devolucion: () => ({ facturaCompraBase }) (opcional: devolución al proveedor),
     *             devolucionCliente: () => number | null (opcional, solo modo 'entrada': devolución del cliente; devuelve la
     *             factura base o null. Con factura base los lotes son opcionales), activo: () => bool (opcional;
     *             false = botón oculto), sinMovimiento: () => bool (opcional; true = los lotes ya están en la entrega: botón oculto),
     *             aviso: bool (opcional, solo salidas de venta: bajo el botón avisa de los lotes vencidos o por vencer),
     *             retenidos: () => [{ codLote, cantidad, fechaVencimiento }] (opcional, solo salidas: lo que la línea guardada
     *             en edición ya sacó, con el mismo artículo y almacén; la disponibilidad de la API no lo incluye),
     *             fecha: () => 'aaaa-mm-dd' | '' (opcional; fecha con la que la API evalúa los vencidos, '' = hoy) }
     * Cambiar el artículo, el almacén o la cantidad (o, en la devolución del cliente, la factura base) invalida los lotes
     * elegidos (se comparan con firmaLinea): la salida vuelve al reparto automático y la entrada pide revisarlos (la ventana
     * conserva lo escrito; los lotes de la venta solo se precargan si no hay nada escrito). Una propuesta aceptada sin cambios
     * no cuenta como escrita: con otra factura base la ventana abre vacía y vuelve a precargar.
     */
    App.lotesDeLinea = function (opciones) {
        const salida = opciones.modo === 'salida';
        const devolucion = Boolean(opciones.devolucion);
        const devolucionCliente = !salida && Boolean(opciones.devolucionCliente);
        const facturaBase = () => devolucionCliente ? opciones.devolucionCliente() || null : null;
        const activo = () => opciones.activo ? opciones.activo() : true;
        const sinMovimiento = () => opciones.sinMovimiento ? opciones.sinMovimiento() : false;
        const TEXTO_EN_ENTREGA = 'Lotes registrados en el documento base';
        let gestLote = false;
        let lotes = [];
        let firma = '';
        let precargaBase = null; // factura base cuya propuesta se aceptó sin cambios; null = lotes escritos o ninguno
        let peticion = 0;
        const conAviso = Boolean(opciones.aviso) && salida && !devolucion;
        let peticionAviso = 0;
        let esperaAviso = null;

        const articulo = () => $('#detCodArticulo').val() || '';
        const almacen = () => $(opciones.campoAlmacen).val() || '';
        const cantidadBase = () => numero(opciones.cantidadBase());
        const firmaActual = () => firmaLinea(articulo(), almacen(), cantidadBase(), facturaBase());
        const vigentes = () => lotes.length > 0 && firma === firmaActual() ? lotes : [];
        // La misma fecha con la que la API decide si un lote está vencido.
        const fecha = () => opciones.fecha ? opciones.fecha()
            : $('#modalFormulario input[name="FechaContab"]').val() || $('#modalFormulario input[name="FechaDoc"]').val() || '';
        const retenidos = () => salida && opciones.retenidos ? opciones.retenidos() : [];
        // La fecha local de hoy, en aaaa-mm-dd.
        const hoy = () => new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().substring(0, 10);
        let elegidoEnVentana = false; // el usuario aceptó la ventana desde que se cargó la línea o se eligió el artículo
        const puedeForzarVencidos = () => String($(opciones.tabla).data('puede-forzar-vencidos')) === 'true';

        function refrescar() {
            const actuales = vigentes();
            const texto = actuales.length > 0 ? resumen(actuales)
                : salida || (lotes.length === 0 && facturaBase()) ? 'Automático'
                : lotes.length > 0 ? 'Revisar lotes' : 'Indicar lotes';
            $('#detLotesGrupo').toggleClass('d-none', !gestLote || !activo() || sinMovimiento());
            $('#btnLotesLinea').attr('title', texto);
            $('#detLotesTexto').text(texto);
            if (conAviso) actualizarAviso();
        }

        /** Aviso de vencimiento bajo el botón. Va aparte (con retardo) para no hacer esperar a la línea; si falla queda vacío. */
        function actualizarAviso() {
            const $grupo = $('#detLotesGrupo');
            let $aviso = $grupo.find('[data-zona="aviso-lotes"]');
            if ($aviso.length === 0)
                $aviso = $('<div class="small text-warning-emphasis mt-1" data-zona="aviso-lotes" aria-live="polite"></div>').appendTo($grupo);
            $aviso.text('');
            const esta = ++peticionAviso; // las respuestas de antes ya no valen
            clearTimeout(esperaAviso);
            if (!gestLote || !activo() || sinMovimiento() || !articulo() || !almacen() || !(cantidadBase() > 0)) return;
            esperaAviso = setTimeout(async () => {
                const clave = firmaActual();
                const elegidos = vigentes();
                const datos = { articulo: articulo(), almacen: almacen(), fecha: fecha() };
                // Lo elegido se busca en los disponibles; sin elegir nada basta la propuesta por vencimiento.
                const propios = retenidos();
                let frases;
                if (elegidos.length === 0 && propios.length === 0) {
                    const r = await pedir('/Lotes/Propuesta', { ...datos, cantidad: cantidadBase() });
                    if (!r.resultado || !r.dato) return;
                    frases = textoAviso([], r.dato.lotes, []);
                } else {
                    const r = await pedir('/Lotes/Disponibles', datos);
                    if (!r.resultado || !r.dato) return;
                    const repartidos = elegidos.length > 0 ? elegidos : (await proponer(datos, propios, {})).lotes;
                    frases = textoAviso(repartidos, [], sumarRetenidos(r.dato, propios, hoy()));
                }
                if (esta !== peticionAviso || clave !== firmaActual()) return;
                $aviso.text(frases.join('. '));
            }, 300);
        }

        function fijar(conLote, nuevos, nuevaFirma, nuevaPrecarga) {
            peticion++;
            elegidoEnVentana = false;
            precargaBase = nuevaPrecarga;
            gestLote = conLote;
            lotes = nuevos;
            firma = nuevaFirma;
            refrescar();
        }

        async function pedir(url, datos) {
            try {
                return await $.ajax({ url, method: 'GET', data: datos, cache: false }) ?? {};
            } catch (e) {
                return {};
            }
        }

        /** Reparto de salida para la línea: conserva lo retenido y pide a la API la propuesta solo de lo que falte. */
        async function proponer(datos, propios, extra) {
            const conservados = repartoRetenido(propios, cantidadBase());
            const falta = redondear(cantidadBase() - sumar(conservados));
            if (!(falta > 0)) return { lotes: conservados };
            const propuesta = await pedir('/Lotes/Propuesta', { ...datos, cantidad: falta, ...extra });
            if (!propuesta.resultado || !propuesta.dato) return { lotes: conservados, error: true, mensaje: propuesta.mensaje };
            return {
                lotes: unirLotes(conservados, propuesta.dato.lotes),
                faltante: numero(propuesta.dato.faltante),
                disponible: redondear(sumar(conservados) + numero(propuesta.dato.disponibleUtilizable))
            };
        }

        async function abrir($boton) {
            if (!gestLote || !activo() || sinMovimiento()) return;
            const base = facturaBase();
            // La propuesta de la devolución también necesita el almacén.
            if (!articulo() || ((salida || base) && !almacen())) return App.mostrarError('Elige primero el artículo y el almacén.');
            if (!(cantidadBase() > 0)) return App.mostrarError('Indica primero la cantidad de la línea.');

            const clave = firmaActual();
            const esta = ++peticion;
            const datos = { articulo: articulo(), almacen: almacen(), fecha: fecha() };
            const ventana = {
                modal: $('#modalFormulario'), titulo: 'Lotes de la línea', modo: opciones.modo, devolucion,
                cantidadBase: cantidadBase(), codigoBase: '(unidad base)', devolverFoco: $boton,
                onAceptar: elegidos => {
                    // Sigue siendo la propuesta si se acepta tal como llegó, o si no cambia una que ya lo era.
                    const igualA = filas => firmaFilas(elegidos, ventana.existentes) === firmaFilas(filas, ventana.existentes);
                    precargaBase = propuestos && igualA(propuestos) ? base
                        : precargaBase === base && igualA(lotes) ? precargaBase : null;
                    elegidoEnVentana = true;
                    lotes = elegidos; firma = clave; refrescar();
                }
            };
            let propuestos = null; // lo que se precargó al abrir esta vez (solo devolución del cliente)

            if (salida) {
                const disponibles = await pedir('/Lotes/Disponibles', datos);
                if (!disponibles.resultado) {
                    if (esta === peticion) App.mostrarError(disponibles.mensaje || 'No se pudieron cargar los lotes.');
                    return;
                }
                const propios = retenidos();
                ventana.disponibles = sumarRetenidos(disponibles.dato ?? [], propios, hoy());
                ventana.puedeForzarVencidos = puedeForzarVencidos();
                ventana.lotes = vigentes();
                // Sin lotes elegidos se propone el reparto por vencimiento y el usuario lo puede cambiar.
                if (ventana.lotes.length === 0) {
                    const compraBase = devolucion ? opciones.devolucion().facturaCompraBase : null;
                    const extra = devolucion ? { devolucion: true, ...(compraBase ? { facturaCompraBase: compraBase } : {}) } : {};
                    const propuesta = await proponer(datos, propios, extra);
                    ventana.lotes = propuesta.lotes;
                    if (propuesta.error) {
                        ventana.aviso = propuesta.mensaje
                            || (devolucion ? 'No se pudo proponer el reparto de lotes.' : 'No se pudo proponer el reparto por vencimiento.');
                    } else if (propuesta.faltante > 0) {
                        ventana.aviso = `No hay existencias suficientes en ${devolucion ? 'lotes' : 'lotes utilizables'} (disponible ${devolucion ? '' : 'utilizable '}${propuesta.disponible}, requerido ${cantidadBase()}).`;
                    }
                }
            } else {
                // Solo son sugerencias: si no cargan, el número se escribe a mano y la API valida las fechas.
                const existentes = await pedir('/Lotes/Existentes', datos);
                ventana.existentes = existentes.resultado ? existentes.dato ?? [] : [];
                // La propuesta de otra factura base, aceptada sin cambios, se descarta.
                ventana.lotes = precargaBase !== null && precargaBase !== base ? [] : lotes;
                ventana.devolucionCliente = devolucionCliente;
                ventana.facturaBase = base;
                // Devolución con factura base y sin nada escrito: se precargan los lotes que salieron en la venta.
                if (base && ventana.lotes.length === 0) {
                    const propuesta = await pedir('/Lotes/Propuesta',
                        { ...datos, cantidad: cantidadBase(), devolucionCliente: true, facturaBase: base });
                    if (propuesta.resultado && propuesta.dato) {
                        ventana.lotes = propuestos = propuesta.dato.lotes ?? [];
                        if (numero(propuesta.dato.faltante) > 0)
                            ventana.aviso = `La factura base no alcanza para la cantidad de la línea (por devolver ${numero(propuesta.dato.disponibleUtilizable)}, requerido ${cantidadBase()}).`;
                    } else {
                        ventana.aviso = propuesta.mensaje || 'No se pudieron proponer los lotes de la venta.';
                    }
                }
            }

            // Mientras se cargaba, la línea pudo cambiar o cerrarse el formulario.
            if (esta !== peticion || clave !== firmaActual() || !ventana.modal.hasClass('show')) return;
            App.ventanaLotes(ventana);
        }

        /** Celda de descripción: el resumen de lotes debajo del texto; en consulta abre la ventana de solo lectura. */
        function celda(linea, indice, consulta) {
            const actuales = linea.lotes ?? linea.Lotes ?? [];
            if (actuales.length === 0) {
                if (consulta || !linea._gestLote) return '';
                if (linea._sinMovimiento) return `<div class="small text-muted">${TEXTO_EN_ENTREGA}</div>`;
                if (facturaBase()) return '<div class="small text-muted">Lotes: automático (los de la venta)</div>';
                return salida
                    ? `<div class="small text-muted">Lotes: automático ${devolucion ? '(primero los de la compra)' : 'por vencimiento'}</div>`
                    : '<div class="small text-danger">Indicar lotes</div>';
            }
            const texto = escapar(resumen(actuales));
            return consulta
                ? `<div><button type="button" class="btn btn-link btn-sm p-0 text-start btn-ver-lotes" data-indice="${indice}" title="Ver lotes"><i class="fa-solid fa-layer-group me-1" aria-hidden="true"></i>${texto}</button></div>`
                : `<div class="small text-muted">${texto}</div>`;
        }

        $(document).on('click', '#btnLotesLinea', function () { abrir($(this)); });
        $(document).on('input change', `#detCodArticulo, #detCantidad, #detUomEntry, ${opciones.campoAlmacen}`, refrescar);
        $(document).on('click', `${opciones.tabla} .btn-ver-lotes`, function () {
            const linea = opciones.lineas()[Number($(this).data('indice'))];
            if (!linea) return;
            const guardados = linea.lotes ?? linea.Lotes ?? [];
            App.ventanaLotes({
                modal: $('#modalFormulario'), titulo: 'Lotes de la línea', modo: 'lectura', lotes: guardados,
                cantidadBase: linea.cantidadBase ?? linea._cantidadBase ?? sumar(guardados), codigoBase: '(unidad base)', devolverFoco: $(this)
            });
        });

        return {
            refrescar,
            celda,
            /** true si el usuario aceptó la ventana en la línea que está en captura. */
            elegidos: () => elegidoEnVentana,
            /** Al elegir (o quitar, con null) el artículo de la línea. */
            alElegirArticulo: a => fijar((a?.gestLote ?? a?.GestLote) === 'S', [], '', null),
            /** Al abrir una línea ya agregada para editarla. */
            cargarLinea: linea => fijar(Boolean(linea._gestLote), linea.Lotes ?? [],
                firmaLinea(linea.CodArticulo, linea[opciones.propiedadAlmacen], linea._cantidadBase,
                    devolucionCliente ? linea._facturaBase : null), linea._precargaBase ?? null),
            /** Pone los lotes en la línea que se va a guardar. Devuelve el mensaje de error o null. */
            aplicar: function (linea) {
                linea._gestLote = gestLote && activo();
                // La base con la que se eligieron los lotes: al volver a editar la línea se compara con la actual.
                if (devolucionCliente) {
                    linea._facturaBase = facturaBase();
                    linea._precargaBase = precargaBase;
                }
                linea._sinMovimiento = linea._gestLote && sinMovimiento();
                if (!linea._gestLote || linea._sinMovimiento) return null;
                const actuales = vigentes();
                if (!salida && actuales.length === 0 && lotes.length > 0)
                    return devolucionCliente
                        ? 'Cambió el artículo, el almacén, la cantidad o la factura base de la línea: revisa los lotes.'
                        : 'Cambió el artículo, el almacén o la cantidad de la línea: revisa los lotes.';
                const mensaje = salida ? validarSalida(actuales, cantidadBase()) : validarEntrada(actuales, cantidadBase(), facturaBase());
                // Sin lotes no se envían: el servidor los reparte (salida por vencimiento, devolución con los de la venta).
                if (!mensaje && actuales.length > 0) linea.Lotes = actuales;
                return mensaje;
            }
        };
    };
})(typeof window !== 'undefined' ? window : globalThis);
