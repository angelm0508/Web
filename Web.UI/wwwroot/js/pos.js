/*
 * Punto de venta (Views/Pos/Index.cshtml). Un solo IIFE con módulos internos: Puro (cálculos y HTML sin DOM, se pueden
 * probar con node), Buscador, Lista, Cliente, Cobro, Ticket, VentasDelDia y Atajos.
 *
 * El navegador NO fija importes: el total que se muestra es una ESTIMACIÓN con los precios de la búsqueda y la tasa del
 * impuesto de la configuración, redondeada como la API (línea: bruto = cantidad × precio a 2 decimales, medio hacia
 * arriba; impuesto = bruto sin redondear × tasa / 100 a 2 decimales). Lo que vale es el ticket que devuelve la API.
 */
(function (global) {
    'use strict';

    // =====================================================================================================
    // Puro: sin DOM ni jQuery.
    // =====================================================================================================
    const Puro = (function () {
        const MAXIMA_CANTIDAD = 9999.999;
        const MINIMA_CANTIDAD = 0.001;         // 3 decimales: alcanza para básculas que pesan de 5 en 5 gramos
        const CANTIDAD_A_CONFIRMAR = 999;      // una cantidad tecleada mayor pide confirmación
        const MAXIMOS_DIGITOS_CANTIDAD = 5;    // más dígitos = casi seguro un código escaneado en la cantidad
        const TOPE_IMPORTE = 10000000;         // un importe de 8 o más dígitos enteros no es dinero real (escaneo)
        const FACTOR_MAXIMO_EFECTIVO = 10;     // efectivo de más de 10 veces el total: fuera de rango
        const MENSAJE_IMPORTE_FUERA_DE_RANGO = 'Importe fuera de rango: revisa el efectivo recibido.';
        const MENSAJE_SESION_EXPIRADA = 'Tu sesión expiró: vuelve a iniciar sesión.';
        const MENSAJE_VENTA_INCIERTA = 'No se pudo confirmar la venta. Revisa «Ventas del día» antes de volver a cobrar.';
        const LONGITUD_MAXIMA_NIT = 15;                 // columna Nit (NitDocumento en la API)
        const LONGITUD_MAXIMA_NOMBRE_CLIENTE = 200;     // columna SocioNegocio.Nombre (PosDomain.LongitudMaximaNombreCliente)

        /** Redondeo a 2 decimales, medio alejándose de cero (MidpointRounding.AwayFromZero), sin el ruido binario de JS. */
        function redondear2(valor) {
            const n = Number(valor);
            if (!Number.isFinite(n) || n === 0) return 0;
            // toFixed(10) usa el valor binario exacto: 3.3449999999999998 -> "3.3450000000".
            const partes = Math.abs(n).toFixed(10).split('.');
            let centavos = Number(partes[0]) * 100 + Number(partes[1].slice(0, 2));
            if (Number(partes[1][2]) >= 5) centavos += 1;
            const r = centavos / 100;
            return n < 0 && r !== 0 ? -r : r;
        }

        /** Importe escrito por el usuario: número >= 0 con 2 decimales; vacío, inválido o negativo = 0. */
        function normalizarImporte(valor) {
            if (valor === null || valor === undefined) return 0;
            const texto = String(valor).trim().replace(',', '.');
            if (texto === '') return 0;
            const n = Number(texto);
            if (!Number.isFinite(n) || n < 0) return 0;
            return redondear2(n);
        }

        /**
         * Cantidad de una línea: de MINIMA_CANTIDAD a MAXIMA_CANTIDAD con hasta 3 decimales (medio hacia arriba; acepta
         * coma decimal). Vacío, texto, cero o negativo = 1.
         */
        function normalizarCantidad(valor) {
            const n = Number(typeof valor === 'string' ? valor.trim().replace(',', '.') : valor);
            if (!Number.isFinite(n) || n <= 0) return 1;
            if (n >= MAXIMA_CANTIDAD) return MAXIMA_CANTIDAD;
            // Notación exponencial para redondear el decimal escrito (1.0005 -> 1.001) sin el ruido binario de n * 1000.
            const redondeada = Number(Math.round(Number(`${n.toFixed(6)}e3`)) + 'e-3');
            return Math.max(MINIMA_CANTIDAD, redondeada);
        }

        /**
         * Cantidad tecleada en una línea: 'rechazar' si tiene más de 5 dígitos (un código escaneado con el foco en la
         * cantidad), 'confirmar' si supera 999 y cambia la actual, 'aplicar' en otro caso. cantidad = la que quedaría.
         */
        function evaluarCantidadTecleada(valor, anterior) {
            const texto = String(valor ?? '').trim();
            const entero = /^[+-]?(\d*)/.exec(texto)[1].replace(/^0+(?=\d)/, '');
            const n = Number(texto.replace(',', '.'));
            if (entero.length > MAXIMOS_DIGITOS_CANTIDAD || (Number.isFinite(n) && Math.abs(n) >= Math.pow(10, MAXIMOS_DIGITOS_CANTIDAD))
                || /e/i.test(texto)) {
                return { accion: 'rechazar', cantidad: normalizarCantidad(anterior) };
            }
            const cantidad = normalizarCantidad(texto);
            // Se compara la parte entera: 999.5 no pide confirmación, 1000 sí.
            if (Math.floor(cantidad) > CANTIDAD_A_CONFIRMAR && cantidad !== normalizarCantidad(anterior)) {
                return { accion: 'confirmar', cantidad };
            }
            return { accion: 'aplicar', cantidad };
        }

        function calcularLinea(cantidad, precio, tasa) {
            const brutoSinRedondear = Number(cantidad) * Number(precio);
            const bruto = redondear2(brutoSinRedondear);
            const impuesto = redondear2(brutoSinRedondear * Number(tasa || 0) / 100);
            return { bruto, impuesto, total: redondear2(bruto + impuesto) };
        }

        function calcularTotales(lineas, tasa) {
            let subtotal = 0;
            let impuesto = 0;
            let total = 0;
            let unidades = 0;
            (lineas || []).forEach(l => {
                const c = calcularLinea(l.cantidad, l.precio, tasa);
                subtotal += c.bruto;
                impuesto += c.impuesto;
                total += c.total;
                unidades += Number(l.cantidad);
            });
            return { subtotal: redondear2(subtotal), impuesto: redondear2(impuesto), total: redondear2(total), unidades };
        }

        function mismoCodigo(a, b) {
            return String(a ?? '').toLowerCase() === String(b ?? '').toLowerCase();
        }

        /** Agrega 1 unidad del artículo (si ya está suma 1). Devuelve una lista nueva. */
        function agregarArticulo(lineas, articulo) {
            const copia = (lineas || []).map(l => Object.assign({}, l));
            const existente = copia.find(l => l.codigo === articulo.codigo);
            if (existente) {
                existente.cantidad = normalizarCantidad(existente.cantidad + 1);
                existente.precio = Number(articulo.precio);
                existente.existencias = Number(articulo.existencias);
                existente.gestLote = Boolean(articulo.gestLote);
                existente.noDisponible = false;
                delete existente.lotes;   // otra cantidad: vuelve al reparto automático
            } else {
                copia.push({
                    codigo: articulo.codigo,
                    nombre: articulo.nombre || articulo.codigo,
                    precio: Number(articulo.precio),
                    existencias: Number(articulo.existencias ?? 0),
                    inventariable: Boolean(articulo.inventariable),
                    gestLote: Boolean(articulo.gestLote),
                    cantidad: 1,
                    noDisponible: false
                });
            }
            return copia;
        }

        /** Al cambiar la cantidad los lotes elegidos dejan de valer (la línea vuelve a automática). */
        function cambiarCantidad(lineas, codigo, cantidad) {
            return (lineas || []).map(l => {
                const copia = Object.assign({}, l);
                if (copia.codigo !== codigo) return copia;
                copia.cantidad = normalizarCantidad(cantidad);
                if (copia.cantidad !== l.cantidad) delete copia.lotes;
                return copia;
            });
        }

        /**
         * Guarda en la línea los lotes elegidos en la ventana. No hace nada si la cantidad ya no es la que se repartió;
         * sin lotes la línea vuelve a automática.
         */
        function fijarLotes(lineas, codigo, lotes, cantidad) {
            return (lineas || []).map(l => {
                const copia = Object.assign({}, l);
                if (copia.codigo !== codigo || copia.cantidad !== cantidad) return copia;
                if (lotes && lotes.length > 0) copia.lotes = lotes;
                else delete copia.lotes;
                return copia;
            });
        }

        /** Resta 1 a la cantidad; si quedara en cero o menos la línea no cambia (para quitarla se usa la X). */
        function restarUno(lineas, codigo) {
            const linea = (lineas || []).find(l => l.codigo === codigo);
            if (!linea || Number(linea.cantidad) - 1 < MINIMA_CANTIDAD) return (lineas || []).map(l => Object.assign({}, l));
            return cambiarCantidad(lineas, codigo, Number(linea.cantidad) - 1);
        }

        function quitarLinea(lineas, codigo) {
            return (lineas || []).filter(l => l.codigo !== codigo).map(l => Object.assign({}, l));
        }

        /** Aviso informativo de existencias (no bloquea: la API valida el stock al cobrar). */
        function avisoExistencias(linea) {
            if (!linea.inventariable) return null;
            if (Number(linea.cantidad) > Number(linea.existencias)) {
                return `Existencias insuficientes (disponible: ${formatoCantidad(linea.existencias)})`;
            }
            return null;
        }

        /**
         * Estado del cobro. pagos: [{ codigo, tipo, nombre, monto, referencia, banco, fechaCheque }]. Igual que la API: el
         * cambio solo puede salir del efectivo y cada forma con importe pide sus datos según su TipoDato (C, T, J).
         */
        function evaluarCobro(total, pagos, formaEfectivo) {
            const totalR = redondear2(total);
            let pagado = 0;
            let efectivo = 0;
            let problema = null;
            const conImporte = [];
            let fueraDeRango = false;
            (pagos || []).forEach(p => {
                const monto = normalizarImporte(p.monto);
                if (monto <= 0) return;
                if (monto >= TOPE_IMPORTE) fueraDeRango = true;
                conImporte.push(p);
                pagado += monto;
                if (mismoCodigo(p.codigo, formaEfectivo)) efectivo += monto;
            });
            pagado = redondear2(pagado);
            efectivo = redondear2(efectivo);
            const falta = Math.max(0, redondear2(totalR - pagado));
            const cambio = Math.max(0, redondear2(pagado - totalR));
            // Tope de cordura: un código escaneado con el foco en el efectivo deja un importe absurdo que, por lo demás,
            // pasaría la validación (el cambio sale del propio efectivo).
            if (totalR >= 1 && efectivo > redondear2(totalR * FACTOR_MAXIMO_EFECTIVO)) fueraDeRango = true;

            if (totalR <= 0) {
                problema = 'La venta no tiene importe.';
            } else if (conImporte.length === 0) {
                problema = 'Indica al menos una forma de pago.';
            } else if (fueraDeRango) {
                problema = MENSAJE_IMPORTE_FUERA_DE_RANGO;
            } else if (falta > 0) {
                problema = `Falta cobrar ${formatoDinero(falta)}.`;
            } else if (cambio > efectivo) {
                problema = 'El cambio solo puede darse con efectivo.';
            } else {
                for (const p of conImporte) {
                    const ref = String(p.referencia ?? '').trim();
                    const banco = String(p.banco ?? '').trim();
                    if (p.tipo === 'C' && !ref) { problema = `${p.nombre}: indica el número de cheque.`; break; }
                    if (p.tipo === 'C' && !banco) { problema = `${p.nombre}: indica el banco.`; break; }
                    if (p.tipo === 'T' && !ref) { problema = `${p.nombre}: indica la referencia de la transferencia.`; break; }
                    if (p.tipo === 'J' && !ref) { problema = `${p.nombre}: indica la autorización o los últimos 4 dígitos.`; break; }
                }
            }
            return { total: totalR, pagado, efectivo, falta, cambio, problema, puedeConfirmar: problema === null };
        }

        /** Pagos para la API: solo los que tienen importe, y los datos extra solo si su forma los usa. */
        function componerPagos(pagos) {
            const limpio = v => {
                const t = String(v ?? '').trim();
                return t === '' ? null : t;
            };
            return (pagos || [])
                .map(p => ({ p, monto: normalizarImporte(p.monto) }))
                .filter(x => x.monto > 0)
                .map(({ p, monto }) => ({
                    codFormaPago: p.codigo,
                    monto,
                    referencia: ['C', 'T', 'J'].includes(p.tipo) ? limpio(p.referencia) : null,
                    banco: ['C', 'T'].includes(p.tipo) ? limpio(p.banco) : null,
                    fechaCheque: p.tipo === 'C' ? limpio(p.fechaCheque) : null
                }));
        }

        /** Cuerpo de POST /Pos/Vender. Sin precios ni cajero: los fija la API. */
        function componerSolicitud(codigoCliente, nit, lineas, pagos) {
            const nitLimpio = String(nit ?? '').trim();
            return {
                codigoCliente: codigoCliente || null,
                nit: nitLimpio === '' ? null : nitLimpio,
                lineas: (lineas || []).map(l => {
                    const linea = { codArticulo: l.codigo, cantidad: normalizarCantidad(l.cantidad) };
                    // Sin lotes elegidos no se envían: la API los reparte por vencimiento.
                    if (l.lotes && l.lotes.length > 0) linea.lotes = l.lotes.map(x => ({ codLote: x.codLote, cantidad: x.cantidad }));
                    return linea;
                }),
                pagos: componerPagos(pagos)
            };
        }

        /** Billete rápido: suma al efectivo; si el efectivo todavía es el total precargado, el primer billete lo reemplaza. */
        function sumarBillete(efectivoActual, billete, esPrecarga) {
            return esPrecarga ? redondear2(billete) : redondear2(normalizarImporte(efectivoActual) + Number(billete));
        }

        /** Efectivo exacto: lo que falta después de las otras formas (>= 0). */
        function efectivoExacto(total, otrosPagos) {
            return Math.max(0, redondear2(Number(total) - normalizarImporte(otrosPagos)));
        }

        /**
         * Respuesta JSON de la Web ({ resultado, ... }). Con la sesión vencida $.get recibe la página de inicio de sesión
         * (HTML, un string): eso no es «sin resultados».
         */
        function esRespuestaApi(r) {
            return r !== null && typeof r === 'object' && typeof r.resultado === 'boolean';
        }

        /**
         * Resultado de POST /Pos/Vender: la venta NO se hizo con certeza solo cuando el controlador lo indica
         * (incierto: false, p. ej. la API la rechazó con un mensaje de negocio). Sin conexión, con la sesión vencida
         * (HTML en vez de JSON) o si la API no respondió, la venta pudo registrarse.
         */
        function ventaIncierta(r) {
            if (r && r.resultado === true) return false;
            return !(r && typeof r === 'object' && r.incierto === false);
        }

        /**
         * Decisión de Enter en el buscador. Prioridad: sugerencia ya resaltada; coincidencia exacta de código/código de
         * barras (lector); si no, según la búsqueda por texto: una sola sugerencia se agrega, varias resaltan la primera
         * (un segundo Enter la agrega) y ninguna muestra «Sin resultados». `exacta` es el artículo exacto o null/undefined.
         * @returns {{accion: 'agregarExacta'|'agregarSugerencia'|'resaltarPrimera'|'sinResultados', indice?: number}}
         */
        function decidirEnter(textoBuscado, exacta, sugerencias, indiceResaltado) {
            const lista = Array.isArray(sugerencias) ? sugerencias : [];
            if (Number.isInteger(indiceResaltado) && indiceResaltado >= 0 && indiceResaltado < lista.length) {
                return { accion: 'agregarSugerencia', indice: indiceResaltado };
            }
            if (String(textoBuscado ?? '').trim() === '') return { accion: 'sinResultados' };
            if (exacta) return { accion: 'agregarExacta' };
            if (lista.length === 1) return { accion: 'agregarSugerencia', indice: 0 };
            if (lista.length > 1) return { accion: 'resaltarPrimera', indice: 0 };
            return { accion: 'sinResultados' };
        }

        /**
         * Precarga del formulario «Cliente nuevo» con lo que el cajero ya escribió en el buscador de clientes: si parece un
         * NIT (solo dígitos y guiones, con al menos un dígito y a lo sumo una K/k final, hasta 15 caracteres) o es «CF», va
         * al NIT; si no y tiene letras, va al nombre (recortado al ancho de la columna); si no, nada.
         * @returns {{nombre: string, nit: string}}
         */
        function precargarClienteNuevo(texto) {
            const t = String(texto ?? '').trim();
            if (t.toUpperCase() === 'CF') return { nombre: '', nit: 'CF' };
            if (t.length <= LONGITUD_MAXIMA_NIT && /^[0-9-]*[0-9][0-9-]*[Kk]?$/.test(t)) return { nombre: '', nit: t };
            if (/\p{L}/u.test(t)) return { nombre: t.slice(0, LONGITUD_MAXIMA_NOMBRE_CLIENTE).trim(), nit: '' };
            return { nombre: '', nit: '' };
        }

        function escaparHtml(texto) {
            return String(texto ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
        }

        function formatoDinero(n) {
            return redondear2(n).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
        }

        function formatoCantidad(n) {
            return Number(n ?? 0).toLocaleString('en-US', { maximumFractionDigits: 3 });
        }

        /** Hora HH:mm de una fecha JSON sin zona ("2026-11-19T10:15:00"): se toma del texto para no correrla de zona. */
        function horaDe(fecha) {
            const m = /T(\d{2}:\d{2})/.exec(String(fecha ?? ''));
            return m ? m[1] : '';
        }

        /** Fecha local yyyy-MM-dd (la API compara los vencimientos con la fecha del documento). */
        function fechaIso(fecha) {
            const dos = n => String(n).padStart(2, '0');
            return `${fecha.getFullYear()}-${dos(fecha.getMonth() + 1)}-${dos(fecha.getDate())}`;
        }

        /** Identifica para qué línea se pidió el aviso de vencimiento de sus lotes. */
        function claveAviso(linea, almacen, fecha) {
            return JSON.stringify([linea.codigo, linea.cantidad, almacen, fecha,
                (linea.lotes || []).map(l => [l.codLote, l.cantidad])]);
        }

        /** Texto del aviso a mostrar: mientras se pide (sin valor todavía) se mantiene el anterior de ese artículo. */
        function avisoVisible(valor, anterior) {
            return typeof valor === 'string' ? valor : (anterior || '');
        }

        function htmlBotonLotes(linea, avisoLotes) {
            const elegidos = (linea.lotes || []).map(l => `${l.codLote} ×${formatoCantidad(l.cantidad)}`).join(', ');
            return `<div><button type="button" class="btn btn-sm btn-outline-secondary pos-btn-tactil pos-lotes mt-1" title="Elegir lotes">
                        <i class="fa-solid fa-layer-group me-1" aria-hidden="true"></i>${elegidos ? escaparHtml(elegidos) : 'Lotes: automático'}
                    </button></div>
                    <div class="small text-warning-emphasis pos-aviso-lotes" aria-live="polite">${escaparHtml(avisoLotes)}</div>`;
        }

        function htmlLinea(linea, tasa, avisoLotes) {
            const c = calcularLinea(linea.cantidad, linea.precio, tasa);
            const aviso = avisoExistencias(linea);
            const cod = escaparHtml(linea.codigo);
            return `<tr data-codigo="${cod}">
                <td>
                    <div class="fw-semibold">${escaparHtml(linea.nombre)}</div>
                    <div class="small text-muted font-monospace">${cod}</div>
                    ${linea.gestLote ? htmlBotonLotes(linea, avisoLotes) : ''}
                    ${aviso ? `<span class="pos-aviso-existencias"><i class="fa-solid fa-triangle-exclamation me-1"></i>${escaparHtml(aviso)}</span>` : ''}
                    ${linea.noDisponible ? '<span class="pos-aviso-existencias"><i class="fa-solid fa-triangle-exclamation me-1"></i>No disponible para este cliente</span>' : ''}
                </td>
                <td class="text-end font-monospace">${formatoDinero(linea.precio)}</td>
                <td class="text-center">
                    <div class="pos-cantidad">
                        <button type="button" class="btn btn-outline-secondary pos-btn-cantidad pos-menos" aria-label="Restar uno">&minus;</button>
                        <input type="number" class="form-control pos-input-cantidad" min="${MINIMA_CANTIDAD}" max="${MAXIMA_CANTIDAD}" step="any" inputmode="decimal" value="${normalizarCantidad(linea.cantidad)}" aria-label="Cantidad">
                        <button type="button" class="btn btn-outline-secondary pos-btn-cantidad pos-mas" aria-label="Sumar uno">+</button>
                    </div>
                </td>
                <td class="text-end font-monospace">${formatoDinero(c.bruto)}</td>
                <td class="text-center">
                    <button type="button" class="btn btn-outline-danger pos-btn-cantidad pos-quitar" aria-label="Quitar artículo"><i class="fa-solid fa-xmark"></i></button>
                </td>
            </tr>`;
        }

        function htmlSugerencia(articulo, indice, activo) {
            const sinExistencias = articulo.inventariable && Number(articulo.existencias) <= 0;
            const barras = articulo.codigoBarras ? ` · ${escaparHtml(articulo.codigoBarras)}` : '';
            return `<li class="list-group-item list-group-item-action d-flex justify-content-between align-items-center${activo ? ' active' : ''}"
                        id="posSugerencia${indice}" role="option" aria-selected="${activo ? 'true' : 'false'}" data-indice="${indice}">
                <div>
                    <div class="fw-semibold">${escaparHtml(articulo.nombre)}</div>
                    <div class="small font-monospace${activo ? '' : ' text-muted'}">${escaparHtml(articulo.codigo)}${barras}</div>
                </div>
                <div class="text-end">
                    <div class="font-monospace">${formatoDinero(articulo.precio)}</div>
                    <div class="small${sinExistencias ? ' text-danger' : (activo ? '' : ' text-muted')}">Exist.: ${formatoCantidad(articulo.existencias)}</div>
                </div>
            </li>`;
        }

        function htmlRapido(articulo, indice) {
            return `<button type="button" class="btn btn-outline-primary pos-rapido" data-indice="${indice}" title="${escaparHtml(articulo.nombre)}">
                <span>${escaparHtml(articulo.nombre)}</span>
                <span class="pos-rapido-precio">${formatoDinero(articulo.precio)}</span>
            </button>`;
        }

        function htmlVentaDelDia(venta) {
            const cancelada = venta.cancelada ? ' <span class="badge text-bg-danger">Cancelada</span>' : '';
            return `<tr${venta.cancelada ? ' class="text-muted"' : ''}>
                <td class="font-monospace">${escaparHtml(horaDe(venta.fecha))}</td>
                <td class="font-monospace">${escaparHtml(venta.serie)}-${escaparHtml(venta.numDoc)}</td>
                <td>${escaparHtml(venta.nombreCliente || venta.codigoCliente)}${cancelada}</td>
                <td class="text-end font-monospace">${formatoDinero(venta.total)}</td>
                <td class="text-end">
                    <button type="button" class="btn btn-sm btn-outline-primary pos-reimprimir" data-factura="${Number(venta.facturaEntry)}">
                        <i class="fa-solid fa-print me-1"></i>Reimprimir
                    </button>
                </td>
            </tr>`;
        }

        return {
            MAXIMA_CANTIDAD, CANTIDAD_A_CONFIRMAR, MENSAJE_IMPORTE_FUERA_DE_RANGO, MENSAJE_SESION_EXPIRADA, MENSAJE_VENTA_INCIERTA,
            redondear2, normalizarImporte, normalizarCantidad, evaluarCantidadTecleada, calcularLinea, calcularTotales,
            LONGITUD_MAXIMA_NIT, LONGITUD_MAXIMA_NOMBRE_CLIENTE,
            esRespuestaApi, ventaIncierta, decidirEnter, precargarClienteNuevo,
            agregarArticulo, cambiarCantidad, fijarLotes, fechaIso, restarUno, quitarLinea, avisoExistencias,
            evaluarCobro, componerPagos, componerSolicitud, sumarBillete, efectivoExacto,
            escaparHtml, formatoDinero, formatoCantidad, horaDe, mismoCodigo,
            claveAviso, avisoVisible, htmlLinea, htmlSugerencia, htmlRapido, htmlVentaDelDia
        };
    })();

    if (typeof module !== 'undefined' && module.exports) {
        module.exports = Puro;
    }

    const $ = global.jQuery;
    if (!$ || !global.document) return;

    $(function () {
        const raiz = document.getElementById('posApp');
        if (!raiz) return;   // sin configuración completa la vista muestra solo el aviso

        const config = {
            clienteDefecto: {
                codigo: raiz.dataset.clienteCodigo || '',
                nombre: raiz.dataset.clienteNombre || raiz.dataset.clienteCodigo || '',
                nit: raiz.dataset.clienteNit || ''
            },
            tasa: Number(raiz.dataset.tasa) || 0,
            formaEfectivo: raiz.dataset.formaEfectivo || '',
            almacen: raiz.dataset.codAlmacen || '',
            puedeForzarVencidos: raiz.dataset.puedeForzarVencidos === 'true',
            puedeCobrar: raiz.dataset.puedeCobrar === 'true'
        };

        // ---- Utilidades de pantalla ----------------------------------------------------------------------
        let modalesAbiertos = 0;
        $(raiz).on('show.bs.modal', '.modal', () => { modalesAbiertos++; });
        $(raiz).on('hidden.bs.modal', '.modal', () => {
            modalesAbiertos = Math.max(0, modalesAbiertos - 1);
            enfocarBuscador();
        });

        /** La ventana de lotes (App.ventanaLotes) no es un modal de Bootstrap: es una capa hija de #posApp. */
        function ventanaLotesAbierta() {
            return $(raiz).children('.ventana-lotes').length > 0;
        }

        function hayDialogoAbierto() {
            return modalesAbiertos > 0 || ventanaLotesAbierta() || (global.Swal && Swal.isVisible());
        }

        function enfocarBuscador(seleccionar) {
            setTimeout(() => {
                if (hayDialogoAbierto()) return;
                const el = document.getElementById('posBuscador');
                el.focus();
                if (seleccionar) el.select();
            }, 0);
        }

        function modal(id) {
            return bootstrap.Modal.getOrCreateInstance(document.getElementById(id));
        }

        /** Enfoca con el focus() nativo. `.trigger('focus')` de jQuery deja su estado interno atascado en algunos campos
         *  y, desde la segunda apertura de un modal, ya no enfoca nada (lo escrito se pierde). Acepta selector, elemento o jQuery. */
        function enfocar(destino) {
            const el = $(destino)[0];
            if (el) el.focus();
        }

        /** Cierra un modal (si está abierto) y luego llama a despues: evita abrir otro mientras el primero se oculta. */
        function cerrarModalY(id, despues) {
            const el = document.getElementById(id);
            if (!el.classList.contains('show')) {
                despues();
                return;
            }
            let hecho = false;
            const terminar = () => {
                if (hecho) return;
                hecho = true;
                $(el).off('hidden.bs.modal', terminar);
                despues();
            };
            $(el).one('hidden.bs.modal', terminar);
            modal(id).hide();
            // Respaldo: si hide() llegó en plena transición de apertura, Bootstrap lo ignora y «hidden» no se dispara.
            let reintentado = false;
            (function respaldo() {
                setTimeout(() => {
                    if (hecho) return;
                    if (el.classList.contains('show') && !reintentado) {
                        reintentado = true;
                        modal(id).hide();
                        respaldo();
                    } else {
                        terminar();
                    }
                }, 600);
            })();
        }

        /**
         * Antes de F2/F4/F9 o de abrir cobro, cliente o ventas del día: quita el foco del campo activo para que una
         * cantidad editada sin salir del campo se confirme (su «change») antes de actuar. Devuelve false si esa cantidad
         * quedó pendiente de confirmación (entonces no se debe seguir).
         */
        function confirmarEdicionPendiente() {
            const activo = document.activeElement;
            if (activo && activo !== document.body && typeof activo.blur === 'function') activo.blur();
            return !Lista.cantidadPorConfirmar();
        }

        /** SweetAlert de error (diferido: que la tecla que lo provocó no lo cierre) y foco de vuelta al buscador. */
        function avisarError(mensaje) {
            setTimeout(() => {
                Swal.fire({ icon: 'error', title: 'Error', text: mensaje || 'Ocurrió un error inesperado.' })
                    .then(() => enfocarBuscador());
            }, 0);
        }

        let temporizadorMensaje = null;
        function mostrarMensaje(texto) {
            const $m = $('#posMensajeBuscador');
            clearTimeout(temporizadorMensaje);
            $m.text(texto).removeClass('d-none');
            temporizadorMensaje = setTimeout(() => $m.addClass('d-none').text(''), 5000);
        }

        function ocultarMensaje() {
            clearTimeout(temporizadorMensaje);
            $('#posMensajeBuscador').addClass('d-none').text('');
        }

        // Un clic fuera de un campo devuelve el foco al buscador (los botones hacen su acción y luego vuelve).
        $('#posPantalla').on('click', function (e) {
            if ($(e.target).closest('input, select, textarea, a, label').length) return;
            enfocarBuscador();
        });

        // =================================================================================================
        // Cliente
        // =================================================================================================
        const Cliente = (function () {
            let actual = Object.assign({}, config.clienteDefecto);
            let buscador = null;

            function pintar() {
                $('#posClienteNombre').text(actual.nombre || actual.codigo);
                $('#posClienteCodigo').text(actual.codigo);
            }

            function fijar(cliente, refrescar) {
                const cambio = !Puro.mismoCodigo(cliente.codigo, actual.codigo);
                actual = { codigo: cliente.codigo, nombre: cliente.nombre || cliente.codigo, nit: cliente.nit || '' };
                $('#posNit').val(actual.nit || 'CF');
                pintar();
                if (cambio && refrescar) Lista.refrescarPrecios();
            }

            function esDefecto() {
                return Puro.mismoCodigo(actual.codigo, config.clienteDefecto.codigo);
            }

            function abrir() {
                if (!confirmarEdicionPendiente()) return;
                buscador.establecer(null);
                $('#posClienteSesion').addClass('d-none');
                mostrarBusqueda();
                modal('posModalCliente').show();
            }

            // ---- Cliente nuevo rápido (solo con Pos.Agregar: sin permiso la vista no trae el formulario) ----
            let enviandoNuevo = false;
            const puedeCrear = () => config.puedeCobrar && $('#posClienteNuevo').length > 0;

            /** Vuelve el modal a la búsqueda (oculta el formulario de cliente nuevo y el «Crear cliente»). */
            function mostrarBusqueda() {
                $('#posClienteNuevo').addClass('d-none');
                $('#posClienteBusqueda, #posClienteAccionesBusqueda').removeClass('d-none');
                $('#posModalClienteTitulo').text('Cambiar cliente');
                mostrarSinResultados(null);
                ocultarErrorNuevo();
            }

            /** «Crear cliente "texto"» cuando la búsqueda de ese texto no encontró nada (null lo oculta). */
            function mostrarSinResultados(texto) {
                const $s = $('#posClienteSinResultados');
                if (!$s.length) return;
                $('#posBtnCrearDesdeBusquedaTexto').text(texto ? `Crear cliente "${texto}"` : '');
                $s.toggleClass('d-none', !texto);
            }

            function abrirNuevo() {
                if (!puedeCrear()) return;
                const p = Puro.precargarClienteNuevo($('#posClienteBuscar').val());
                $('#posClienteNuevoNombre').val(p.nombre);
                $('#posClienteNuevoNit').val(p.nit);
                ocultarErrorNuevo();
                $('#posClienteSugerencias').addClass('d-none');
                $('#posClienteBusqueda, #posClienteAccionesBusqueda').addClass('d-none');
                $('#posClienteNuevo').removeClass('d-none');
                $('#posModalClienteTitulo').text('Cliente nuevo');
                enfocar(p.nombre ? '#posClienteNuevoNit' : '#posClienteNuevoNombre');
            }

            function volverABusqueda() {
                if (enviandoNuevo) return;
                mostrarBusqueda();
                enfocar('#posClienteBuscar');
            }

            function errorNuevo(mensaje, campo) {
                $('#posClienteNuevoError').text(mensaje).removeClass('d-none');
                if (campo) enfocar(campo);
            }

            function ocultarErrorNuevo() {
                $('#posClienteNuevoError').addClass('d-none').text('');
            }

            function botonGuardando(valor) {
                const $b = $('#posBtnClienteGuardar');
                $('#posBtnClienteVolver').prop('disabled', valor);
                if (valor) {
                    $b.prop('disabled', true).attr('data-texto', $b.html())
                        .html('<span class="spinner-border spinner-border-sm me-1" role="status" aria-hidden="true"></span>Guardando...');
                } else {
                    if ($b.attr('data-texto')) $b.html($b.attr('data-texto')).removeAttr('data-texto');
                    $b.prop('disabled', false);
                }
            }

            /**
             * Crea el cliente (POST /Pos/CrearCliente) y, si la API lo confirma, lo deja elegido en la venta igual que al
             * elegirlo en la búsqueda. Un rechazo se muestra en el propio formulario y conserva lo escrito.
             */
            async function guardarNuevo() {
                if (enviandoNuevo || !puedeCrear()) return;
                const nombre = String($('#posClienteNuevoNombre').val() ?? '').trim();
                const nit = String($('#posClienteNuevoNit').val() ?? '').trim();
                if (!nombre) { errorNuevo('El nombre del cliente es obligatorio.', '#posClienteNuevoNombre'); return; }
                if (!nit) { errorNuevo('El NIT es obligatorio (escribe CF si es consumidor final).', '#posClienteNuevoNit'); return; }

                enviandoNuevo = true;
                ocultarErrorNuevo();
                botonGuardando(true);
                let r = null;
                try {
                    r = await App.enviarJson('/Pos/CrearCliente', 'POST', { nombre, nit });
                } finally {
                    enviandoNuevo = false;
                    botonGuardando(false);
                }

                if (r && r.resultado === true && r.dato && r.dato.codigo) {
                    fijar({ codigo: r.dato.codigo, nombre: r.dato.nombre, nit: r.dato.nit }, true);
                    modal('posModalCliente').hide();   // al cerrarse el modal el foco vuelve al buscador
                    return;
                }
                const mensaje = (r && r.mensaje) || 'No se pudo crear el cliente.';
                errorNuevo(mensaje, /NIT/.test(mensaje) ? '#posClienteNuevoNit' : '#posClienteNuevoNombre');
            }

            function iniciar() {
                // Esc con la lista de sugerencias abierta cierra solo la lista (no el modal). Va ANTES de autocompletar,
                // que en su propio keydown oculta la lista: aquí todavía se ve abierta.
                $('#posClienteBuscar').on('keydown', function (e) {
                    if (e.key === 'Escape' && !$('#posClienteSugerencias').hasClass('d-none')
                        && $('#posClienteSugerencias').children().length > 0) {
                        e.stopPropagation();   // Bootstrap escucha Esc en el elemento del modal
                    }
                });
                // Con la sesión vencida la búsqueda recibe la página de inicio de sesión (no es «sin resultados»).
                // Si la búsqueda del texto que sigue escrito no encontró nada, se ofrece «Crear cliente "texto"».
                $(document).ajaxSuccess(function (ev, xhr, ajustes, datos) {
                    const url = String(ajustes.url || '');
                    if (!url.startsWith('/Pos/Clientes')) return;
                    $('#posClienteSesion').toggleClass('d-none', Puro.esRespuestaApi(datos));
                    const buscado = new URLSearchParams(url.split('?')[1] || '').get('texto') ?? '';
                    if (buscado !== $('#posClienteBuscar').val()) return;   // respuesta de una búsqueda anterior
                    const vacia = Puro.esRespuestaApi(datos) && datos.resultado === true && Array.isArray(datos.dato) && datos.dato.length === 0;
                    mostrarSinResultados(vacia && puedeCrear() ? buscado.trim() : null);
                });
                $('#posClienteBuscar').on('input', () => mostrarSinResultados(null));
                $('#posBtnClienteNuevo, #posBtnCrearDesdeBusqueda').on('click', abrirNuevo);
                $('#posBtnClienteVolver').on('click', volverABusqueda);
                $('#posBtnClienteGuardar').on('click', guardarNuevo);
                $('#posClienteNuevoNombre, #posClienteNuevoNit').on('keydown', function (e) {
                    if (e.key === 'Enter') {
                        e.preventDefault();
                        guardarNuevo();
                    }
                });
                buscador = App.autocompletar({
                    texto: $('#posClienteBuscar'),
                    oculto: $('#posClienteBuscarCodigo'),
                    lista: $('#posClienteSugerencias'),
                    error: $('#posClienteBuscarError'),
                    endpoint: '/Pos/Clientes',
                    obtenerCodigo: c => c.codigo,
                    obtenerEtiqueta: c => `${c.codigo} - ${c.nombre}${c.nit ? ' (NIT ' + c.nit + ')' : ''}`,
                    onSeleccion: c => {
                        if (!c) return;
                        fijar(c, true);
                        modal('posModalCliente').hide();
                    },
                    minCaracteres: 2,
                    debounceMs: 250,
                    maxResultados: 10,
                    requerido: false
                });
                $('#posModalCliente').on('shown.bs.modal', () => enfocar('#posClienteBuscar'));
                $('#posBtnCambiarCliente').on('click', abrir);
                $('#posBtnClienteDefecto').on('click', () => {
                    fijar(config.clienteDefecto, true);
                    modal('posModalCliente').hide();
                });
                $('#posNit').on('keydown', function (e) {
                    if (e.key === 'Enter') {
                        e.preventDefault();
                        $(this).trigger('blur');
                        enfocarBuscador();
                    }
                });
                fijar(config.clienteDefecto, false);
            }

            return {
                iniciar, abrir, esDefecto,
                codigo: () => actual.codigo,
                nit: () => $('#posNit').val(),
                restablecer: () => fijar(config.clienteDefecto, false)
            };
        })();

        // =================================================================================================
        // Lista (venta en curso)
        // =================================================================================================
        const Lista = (function () {
            let lineas = [];
            let versionPrecios = 0;

            // Aviso de vencimiento por línea con lote: clave (Puro.claveAviso) -> texto; null mientras se pide.
            let avisos = new Map();
            let mostrados = new Map();   // código -> texto en pantalla: la fila no cambia de alto mientras se vuelve a pedir
            const claveDe = linea => Puro.claveAviso(linea, config.almacen, Puro.fechaIso(new Date()));

            /** Pide los avisos que falten. Nadie espera por ellos; al llegar solo se escribe el texto de la fila: repintar el
             *  carrito borraría una cantidad a medio escribir. */
            function pedirAvisos() {
                lineas.filter(l => l.gestLote).forEach(async linea => {
                    const clave = claveDe(linea);
                    const guardados = avisos;
                    if (guardados.has(clave)) return;
                    guardados.set(clave, null);
                    // La línea pudo cambiar mientras tanto: solo se escribe si sigue siendo la que se consultó.
                    const escribir = texto => {
                        const actual = lineas.find(l => l.codigo === linea.codigo);
                        if (guardados !== avisos || !actual || claveDe(actual) !== clave) return;
                        mostrados.set(linea.codigo, texto);
                        $('#posLineas tr').filter(function () { return this.getAttribute('data-codigo') === linea.codigo; })
                            .find('.pos-aviso-lotes').text(texto);
                    };
                    const elegidos = linea.lotes || [];
                    const datos = { articulo: linea.codigo, almacen: config.almacen, fecha: Puro.fechaIso(new Date()) };
                    const r = elegidos.length > 0
                        ? await pedirLotes('/Lotes/Disponibles', datos)
                        : await pedirLotes('/Lotes/Propuesta', { ...datos, cantidad: linea.cantidad });
                    if (!r || !r.resultado || !r.dato) {
                        guardados.delete(clave);   // se vuelve a intentar en el siguiente repintado
                        escribir('');
                        return;
                    }
                    const frases = elegidos.length > 0
                        ? global.LotesLinea.textoAviso(elegidos, [], r.dato)
                        : global.LotesLinea.textoAviso([], r.dato.lotes, []);
                    guardados.set(clave, frases.join('. '));
                    escribir(guardados.get(clave));
                });
            }

            function pintar() {
                mostrados = new Map(lineas.map(l => [l.codigo, Puro.avisoVisible(avisos.get(claveDe(l)), mostrados.get(l.codigo))]));
                $('#posLineas').html(lineas.map(l => Puro.htmlLinea(l, config.tasa, mostrados.get(l.codigo))).join(''));
                $('#posSinLineas').toggleClass('d-none', lineas.length > 0);
                const t = Puro.calcularTotales(lineas, config.tasa);
                $('#posSubtotal').text(Puro.formatoDinero(t.subtotal));
                $('#posImpuesto').text(Puro.formatoDinero(t.impuesto));
                $('#posTotal').text(Puro.formatoDinero(t.total));
                pedirAvisos();
            }

            function agregar(articulo) {
                if (Cobro.enviando()) return;
                lineas = Puro.agregarArticulo(lineas, articulo);
                pintar();
                const $fila = $('#posLineas tr').filter(function () { return this.getAttribute('data-codigo') === articulo.codigo; });
                if ($fila.length) $fila[0].scrollIntoView({ block: 'nearest' });
            }

            function codigoDeFila(el) {
                return $(el).closest('tr').attr('data-codigo');
            }

            function cantidadDe(codigo) {
                const l = lineas.find(x => x.codigo === codigo);
                return l ? l.cantidad : 0;
            }

            /** Al cambiar de cliente el precio puede cambiar (lista de precios): se vuelve a pedir cada artículo. */
            async function refrescarPrecios() {
                const version = ++versionPrecios;
                const cliente = Cliente.codigo();
                const codigos = lineas.map(l => l.codigo);
                const resultados = await Promise.all(codigos.map(codigo =>
                    Promise.resolve($.get('/Pos/PorCodigo', { codigo, cliente })).catch(() => null)));
                if (version !== versionPrecios) return;
                if (resultados.some(r => r !== null && !Puro.esRespuestaApi(r))) {
                    mostrarMensaje(Puro.MENSAJE_SESION_EXPIRADA);   // no se marca nada como «no disponible»
                    return;
                }
                codigos.forEach((codigo, i) => {
                    const r = resultados[i];
                    const linea = lineas.find(l => l.codigo === codigo);
                    if (!linea) return;
                    if (r && r.resultado && r.dato && r.dato.codigo === codigo) {
                        linea.precio = Number(r.dato.precio);
                        linea.existencias = Number(r.dato.existencias);
                        linea.noDisponible = false;
                    } else {
                        linea.noDisponible = true;
                    }
                });
                pintar();
            }

            let porConfirmar = false;   // cantidad > 999 esperando la confirmación del usuario

            /**
             * Cantidad tecleada (change del campo, síncrono también al quitarle el foco con blur()): se aplica, se rechaza
             * (más de 5 dígitos: un código escaneado en la cantidad) o pide confirmación (más de 999).
             */
            function aplicarCantidadTecleada(codigo, valor) {
                if (porConfirmar || !lineas.some(l => l.codigo === codigo)) return;
                const anterior = cantidadDe(codigo);
                const d = Puro.evaluarCantidadTecleada(valor, anterior);
                if (d.accion === 'rechazar') {
                    pintar();   // restablece la cantidad anterior en el campo
                    mostrarMensaje('Cantidad no válida: ¿se escaneó un código en la cantidad? Vuelve a escanearlo en el buscador.');
                    enfocarBuscador();
                    return;
                }
                if (d.accion === 'confirmar') {
                    porConfirmar = true;
                    pintar();   // mientras se confirma, la lista (y el total) siguen con la cantidad anterior
                    setTimeout(async () => {
                        let r = null;
                        try {
                            r = await Swal.fire({
                                icon: 'question',
                                title: `¿Confirmas una cantidad de ${Puro.formatoCantidad(d.cantidad)}?`,
                                showCancelButton: true,
                                confirmButtonText: 'Sí, confirmar',
                                cancelButtonText: 'No',
                                focusCancel: true
                            });
                        } finally {
                            porConfirmar = false;
                        }
                        if (r && r.isConfirmed && lineas.some(l => l.codigo === codigo)) {
                            lineas = Puro.cambiarCantidad(lineas, codigo, d.cantidad);
                            pintar();
                        }
                        enfocarBuscador();
                    }, 0);
                    return;
                }
                lineas = Puro.cambiarCantidad(lineas, codigo, d.cantidad);
                pintar();
                enfocarBuscador();
            }

            let peticionLotes = 0;

            async function pedirLotes(url, datos) {
                try {
                    return await $.ajax({ url, method: 'GET', data: datos, cache: false });
                } catch (e) {
                    return null;
                }
            }

            /** Ventana para elegir los lotes de una línea; sin lotes elegidos se precarga el reparto por vencimiento. */
            async function abrirLotes(codigo) {
                if (Cobro.enviando() || !confirmarEdicionPendiente()) return;
                const linea = lineas.find(l => l.codigo === codigo);
                if (!linea || !linea.gestLote) return;
                const esta = ++peticionLotes;
                const cantidad = linea.cantidad;
                const datos = { articulo: codigo, almacen: config.almacen, fecha: Puro.fechaIso(new Date()) };
                // Mientras se carga, la línea pudo cambiar o el cajero pudo abrir otra ventana.
                const vigente = () => esta === peticionLotes && !hayDialogoAbierto() && !Cobro.enviando()
                    && lineas.some(l => l.codigo === codigo && l.cantidad === cantidad);

                const disponibles = await pedirLotes('/Lotes/Disponibles', datos);
                if (!vigente()) return;
                if (!disponibles || !disponibles.resultado) {
                    mostrarMensaje(disponibles !== null && !Puro.esRespuestaApi(disponibles)
                        ? Puro.MENSAJE_SESION_EXPIRADA
                        : (disponibles && disponibles.mensaje) || 'No se pudieron cargar los lotes.');
                    return;
                }

                let elegidos = linea.lotes || [];
                let aviso = '';
                if (elegidos.length === 0) {
                    const propuesta = await pedirLotes('/Lotes/Propuesta', { ...datos, cantidad });
                    if (!vigente()) return;
                    if (propuesta && propuesta.resultado && propuesta.dato) {
                        elegidos = propuesta.dato.lotes || [];
                        if (Number(propuesta.dato.faltante) > 0) {
                            aviso = `No hay existencias suficientes en lotes utilizables (disponible utilizable ${Puro.formatoCantidad(propuesta.dato.disponibleUtilizable)}, requerido ${Puro.formatoCantidad(cantidad)}).`;
                        }
                    } else {
                        aviso = (propuesta && propuesta.mensaje) || 'No se pudo proponer el reparto por vencimiento.';
                    }
                }

                Buscador.ocultar();
                App.ventanaLotes({
                    modal: $(raiz), titulo: `Lotes: ${linea.nombre}`, modo: 'salida',
                    cantidadBase: cantidad, codigoBase: '(unidad base)',
                    disponibles: disponibles.dato || [], lotes: elegidos, aviso,
                    puedeForzarVencidos: config.puedeForzarVencidos,
                    devolverFoco: $('#posBuscador'),   // el lector de códigos sigue escribiendo en el buscador
                    onAceptar: nuevos => {
                        lineas = Puro.fijarLotes(lineas, codigo, nuevos, cantidad);
                        pintar();
                        enfocarBuscador();
                    }
                });
            }

            /**
             * Antes de actuar con un botón de la línea: si el foco sigue en una cantidad recién tecleada, se aplica.
             * Devuelve false si quedó esperando confirmación (entonces el botón no hace nada).
             */
            function confirmarCantidadEnCurso() {
                if ($(document.activeElement).hasClass('pos-input-cantidad')) return confirmarEdicionPendiente();
                return !porConfirmar;
            }

            function iniciar() {
                $('#posLineas')
                    // Pulsar un botón no debe sacar el foco de la cantidad a medias: su «change» repinta la fila entre
                    // mousedown y mouseup y el click se pierde. La cantidad se aplica ya dentro del click.
                    .on('mousedown', '.pos-lotes, .pos-mas, .pos-menos, .pos-quitar', function (e) {
                        e.preventDefault();
                    })
                    .on('click', '.pos-lotes', function () {
                        abrirLotes(codigoDeFila(this));
                    })
                    .on('click', '.pos-mas', function () {
                        const codigo = codigoDeFila(this);   // antes de confirmar: el repintado quita el botón
                        if (!confirmarCantidadEnCurso()) return;
                        lineas = Puro.cambiarCantidad(lineas, codigo, cantidadDe(codigo) + 1);
                        pintar();
                    })
                    .on('click', '.pos-menos', function () {
                        const codigo = codigoDeFila(this);
                        if (!confirmarCantidadEnCurso()) return;
                        lineas = Puro.restarUno(lineas, codigo);
                        pintar();
                    })
                    .on('click', '.pos-quitar', function () {
                        const codigo = codigoDeFila(this);
                        if (!confirmarCantidadEnCurso()) return;
                        lineas = Puro.quitarLinea(lineas, codigo);
                        pintar();
                    })
                    .on('change', '.pos-input-cantidad', function () {
                        aplicarCantidadTecleada(codigoDeFila(this), this.value);
                    })
                    .on('keydown', '.pos-input-cantidad', function (e) {
                        if (e.key === 'Enter') {
                            e.preventDefault();
                            $(this).trigger('change');
                        }
                    });
                pintar();
            }

            return {
                iniciar, agregar, refrescarPrecios,
                cantidadPorConfirmar: () => porConfirmar,
                // Tras una venta cambian las existencias: los avisos se vuelven a pedir.
                vaciar: () => { versionPrecios++; lineas = []; avisos = new Map(); mostrados = new Map(); pintar(); },
                lineas: () => lineas.map(l => Object.assign({}, l)),
                hayLineas: () => lineas.length > 0,
                total: () => Puro.calcularTotales(lineas, config.tasa).total
            };
        })();

        // =================================================================================================
        // Buscador (lector de códigos y búsqueda por texto)
        // =================================================================================================
        const Buscador = (function () {
            const $input = $('#posBuscador');
            const $lista = $('#posSugerencias');
            let resultados = [];
            let indiceActivo = -1;
            let temporizador = null;
            let ultimaBusqueda = 0;

            function visibles() {
                return !$lista.hasClass('d-none') && resultados.length > 0;
            }

            function ocultar() {
                resultados = [];
                indiceActivo = -1;
                $lista.addClass('d-none').empty();
                $input.attr('aria-expanded', 'false').removeAttr('aria-activedescendant');
            }

            function pintar() {
                if (resultados.length === 0) {
                    ocultar();
                    return;
                }
                $lista.html(resultados.map((a, i) => Puro.htmlSugerencia(a, i, i === indiceActivo)).join('')).removeClass('d-none');
                $input.attr('aria-expanded', 'true');
                if (indiceActivo >= 0) {
                    $input.attr('aria-activedescendant', `posSugerencia${indiceActivo}`);
                    const li = document.getElementById(`posSugerencia${indiceActivo}`);
                    if (li) li.scrollIntoView({ block: 'nearest' });
                } else {
                    $input.removeAttr('aria-activedescendant');
                }
            }

            async function buscar(texto) {
                const id = ++ultimaBusqueda;
                let r = null;
                try {
                    r = await $.get('/Pos/Buscar', { texto, cliente: Cliente.codigo() });
                } catch (e) {
                    r = null;
                }
                if (id !== ultimaBusqueda) return null;   // ya hay una búsqueda más reciente
                if (r !== null && !Puro.esRespuestaApi(r)) {
                    // Página de inicio de sesión (sesión vencida): no es «sin resultados».
                    resultados = [];
                    indiceActivo = -1;
                    pintar();
                    mostrarMensaje(Puro.MENSAJE_SESION_EXPIRADA);
                    return null;
                }
                resultados = r && r.resultado && Array.isArray(r.dato) ? r.dato.slice(0, 20) : [];
                indiceActivo = -1;
                pintar();
                return r;
            }

            function elegir(articulo) {
                ocultar();
                $input.val('');
                ocultarMensaje();
                Lista.agregar(articulo);
                enfocarBuscador();
            }

            /**
             * Enter: la sugerencia resaltada, o el código exacto (lector); si no hay coincidencia, búsqueda por texto
             * (una sola sugerencia se agrega; varias resaltan la primera). Ver Puro.decidirEnter.
             */
            async function alPresionarEnter() {
                if (visibles() && indiceActivo >= 0) {
                    elegir(resultados[indiceActivo]);
                    return;
                }
                const texto = String($input.val() || '').trim();
                if (texto === '') return;
                clearTimeout(temporizador);
                ultimaBusqueda++;            // descarta búsquedas en curso
                ocultar();
                $input.val('');              // listo para el siguiente código del lector

                let r = null;
                try {
                    r = await $.get('/Pos/PorCodigo', { codigo: texto, cliente: Cliente.codigo() });
                } catch (e) {
                    r = null;
                }
                const exacta = r && r.resultado && r.dato ? r.dato : null;
                if (Puro.decidirEnter(texto, exacta, [], -1).accion === 'agregarExacta') {
                    ocultarMensaje();
                    Lista.agregar(exacta);
                    return;
                }

                // Sin coincidencia exacta: se devuelve el texto (si el usuario no escribió otro) y se muestran sugerencias.
                if (String($input.val() || '') !== '') return;
                $input.val(texto);
                if (r !== null && !Puro.esRespuestaApi(r)) {
                    mostrarMensaje(Puro.MENSAJE_SESION_EXPIRADA);
                    return;
                }
                if (texto.length < 2) {
                    mostrarMensaje((r && r.mensaje) || `No se encontró el artículo ${texto}.`);
                    return;
                }
                const b = await buscar(texto);
                if (!b) {
                    if (!r) mostrarMensaje('No se pudo consultar el artículo. Revisa la conexión e intenta de nuevo.');
                    return;   // búsqueda descartada por una más reciente, o sesión vencida (ya avisada)
                }
                const d = Puro.decidirEnter(texto, null, resultados, -1);
                if (d.accion === 'agregarSugerencia') {
                    elegir(resultados[d.indice]);
                } else if (d.accion === 'resaltarPrimera') {
                    indiceActivo = d.indice;
                    pintar();
                } else {
                    mostrarMensaje((r && r.mensaje) || `Sin resultados para «${texto}».`);
                }
            }

            function iniciar() {
                $input.on('input', function () {
                    const valor = String($input.val() || '').trim();
                    clearTimeout(temporizador);
                    if (valor.length < 2) {
                        ultimaBusqueda++;
                        ocultar();
                        return;
                    }
                    temporizador = setTimeout(() => buscar(valor), 250);
                });

                $input.on('keydown', function (e) {
                    if (e.key === 'ArrowDown' && visibles()) {
                        e.preventDefault();
                        indiceActivo = Math.min(indiceActivo + 1, resultados.length - 1);
                        pintar();
                    } else if (e.key === 'ArrowUp' && visibles()) {
                        e.preventDefault();
                        indiceActivo = Math.max(indiceActivo - 1, 0);
                        pintar();
                    } else if (e.key === 'Enter') {
                        e.preventDefault();
                        alPresionarEnter();
                    }
                });

                // mousedown (no click): elige antes de que el input pierda el foco.
                $lista.on('mousedown', 'li', function (e) {
                    e.preventDefault();
                    const articulo = resultados[Number(this.getAttribute('data-indice'))];
                    if (articulo) elegir(articulo);
                });

                $input.on('blur', function () {
                    // Deja tiempo al mousedown de la lista; luego oculta las sugerencias.
                    setTimeout(() => {
                        if (document.activeElement !== $input[0]) ocultar();
                    }, 150);
                });
            }

            return {
                iniciar, ocultar, visibles,
                limpiar: () => { clearTimeout(temporizador); ultimaBusqueda++; ocultar(); $input.val(''); ocultarMensaje(); }
            };
        })();

        // =================================================================================================
        // Rápidos
        // =================================================================================================
        const Rapidos = (function () {
            let articulos = [];

            async function cargar() {
                let r = null;
                try {
                    r = await $.get('/Pos/Rapidos');
                } catch (e) {
                    r = null;
                }
                const $c = $('#posRapidos');
                if (r !== null && !Puro.esRespuestaApi(r)) {
                    $c.html('').append($('<div class="text-muted small"></div>').text(Puro.MENSAJE_SESION_EXPIRADA));
                    return;
                }
                if (!r || !r.resultado) {
                    $c.html('').append($('<div class="text-muted small"></div>').text((r && r.mensaje) || 'No se pudieron cargar los artículos rápidos.'));
                    return;
                }
                articulos = Array.isArray(r.dato) ? r.dato : [];
                $c.html(articulos.length
                    ? articulos.map((a, i) => Puro.htmlRapido(a, i)).join('')
                    : '<div class="text-muted small">No hay artículos rápidos. Márcalos con «Mostrar en el POS» en la ficha del artículo.</div>');
            }

            async function tocar(indice) {
                const articulo = articulos[indice];
                if (!articulo) return;
                // Los rápidos traen el precio del cliente por defecto; con otro cliente se pide su precio.
                if (Cliente.esDefecto()) {
                    Lista.agregar(articulo);
                    return;
                }
                let r = null;
                try {
                    r = await $.get('/Pos/PorCodigo', { codigo: articulo.codigo, cliente: Cliente.codigo() });
                } catch (e) {
                    r = null;
                }
                if (r && r.resultado && r.dato && r.dato.codigo === articulo.codigo) {
                    Lista.agregar(r.dato);
                } else if (r !== null && !Puro.esRespuestaApi(r)) {
                    mostrarMensaje(Puro.MENSAJE_SESION_EXPIRADA);
                } else {
                    mostrarMensaje((r && r.mensaje) || `No se pudo agregar ${articulo.nombre}.`);
                }
            }

            function iniciar() {
                $('#posRapidos').on('click', '.pos-rapido', function () {
                    tocar(Number(this.getAttribute('data-indice')));
                });
                cargar();
            }

            return { iniciar };
        })();

        // =================================================================================================
        // Cobro
        // =================================================================================================
        const Cobro = (function () {
            let enviando = false;          // candado contra doble Enter/F9/clic
            let efectivoPrecargado = false;
            let totalPreparado = null;     // total con que se prepararon los importes (si cambia, se reinician)

            const $filas = () => $('#posTablaPagos .pos-fila-pago');
            const $filaEfectivo = () => $filas().filter('[data-efectivo="S"]').first();

            function leerPagos() {
                return $filas().map(function () {
                    const $f = $(this);
                    return {
                        codigo: $f.attr('data-codigo'),
                        tipo: $f.attr('data-tipo'),
                        nombre: $f.attr('data-nombre'),
                        monto: $f.find('.pos-monto').val(),
                        referencia: $f.find('.pos-referencia').val(),
                        banco: $f.find('.pos-banco').val(),
                        fechaCheque: $f.find('.pos-fecha-cheque').val()
                    };
                }).get();
            }

            function evaluar() {
                return Puro.evaluarCobro(Lista.total(), leerPagos(), config.formaEfectivo);
            }

            function recalcular() {
                const ev = evaluar();
                $('#posCobroTotal').text(Puro.formatoDinero(ev.total));
                $('#posCobroPagado').text(Puro.formatoDinero(ev.pagado));
                if (ev.falta > 0) {
                    $('#posCobroDiferenciaEtiqueta').text('Falta');
                    $('#posCobroDiferencia').text(Puro.formatoDinero(ev.falta)).removeClass('text-success').addClass('text-danger');
                } else {
                    $('#posCobroDiferenciaEtiqueta').text('Cambio');
                    $('#posCobroDiferencia').text(Puro.formatoDinero(ev.cambio)).removeClass('text-danger').addClass('text-success');
                }
                $('#posCobroMensaje').text(ev.problema && (ev.falta === 0 || ev.problema === Puro.MENSAJE_IMPORTE_FUERA_DE_RANGO) ? ev.problema : '');
                $('#posBtnConfirmar').prop('disabled', enviando || !ev.puedeConfirmar);
                return ev;
            }

            function preparar() {
                const total = Lista.total();
                if (totalPreparado === total) return;   // se conservan los importes de un intento anterior
                totalPreparado = total;
                $filas().find('input').val('');
                $filaEfectivo().find('.pos-monto').val(total.toFixed(2));
                efectivoPrecargado = true;
            }

            function abrir() {
                if (!config.puedeCobrar) {
                    mostrarMensaje('No tienes permiso para cobrar.');
                    return;
                }
                // Una cantidad editada sin salir del campo se confirma antes de leer el total.
                if (!confirmarEdicionPendiente()) return;
                if (!Lista.hayLineas()) {
                    mostrarMensaje('Agrega al menos un artículo antes de cobrar.');
                    return;
                }
                Buscador.ocultar();
                preparar();
                recalcular();
                modal('posModalCobro').show();
            }

            function reiniciar() {
                totalPreparado = null;
                efectivoPrecargado = false;
                $filas().find('input').val('');
            }

            function fijarBotonEnviando(valor) {
                const $b = $('#posBtnConfirmar');
                if (valor) {
                    $b.prop('disabled', true).attr('data-texto', $b.html())
                        .html('<span class="spinner-border spinner-border-sm me-1" role="status" aria-hidden="true"></span>Cobrando...');
                } else if ($b.attr('data-texto')) {
                    $b.html($b.attr('data-texto')).removeAttr('data-texto');
                }
            }

            async function confirmar() {
                if (enviando) return;
                const ev = recalcular();
                if (!ev.puedeConfirmar) {
                    $('#posCobroMensaje').text(ev.problema || '');
                    return;
                }
                enviando = true;
                fijarBotonEnviando(true);
                const solicitud = Puro.componerSolicitud(Cliente.codigo(), Cliente.nit(), Lista.lineas(), leerPagos());
                const r = await App.enviarJson('/Pos/Vender', 'POST', solicitud);
                enviando = false;
                fijarBotonEnviando(false);

                if (r && r.resultado && r.dato) {
                    // La venta existe: se limpia ya (aunque el ticket tarde o falle en mostrarse).
                    Lista.vaciar();
                    Cliente.restablecer();
                    Buscador.limpiar();
                    reiniciar();
                    const html = r.html;
                    const factura = r.dato.facturaEntry;
                    cerrarModalY('posModalCobro', () => {
                        if (html) Ticket.mostrar(html, 'venta');
                        else Ticket.cargar(factura, 'venta');
                    });
                    return;
                }

                // Error: se conserva la venta para reintentar. Los precios pudieron cambiar (la API rechaza un total que
                // no cuadra): se vuelven a pedir y el cobro se prepara de nuevo al reabrirlo (importes y total al día).
                totalPreparado = null;
                efectivoPrecargado = false;
                Lista.refrescarPrecios();
                recalcular();
                // Si la API rechazó la venta con un mensaje de negocio se muestra tal cual; si no se sabe (sin conexión,
                // sesión vencida, la API no respondió), la venta pudo registrarse.
                const mensaje = Puro.ventaIncierta(r) ? Puro.MENSAJE_VENTA_INCIERTA : (r && r.mensaje);
                cerrarModalY('posModalCobro', () => avisarError(mensaje));
            }

            function iniciar() {
                const $tabla = $('#posTablaPagos');
                $tabla.on('input', '.pos-monto', function () {
                    if ($(this).closest('.pos-fila-pago').attr('data-efectivo') === 'S') efectivoPrecargado = false;
                    recalcular();
                });
                $tabla.on('input change', '.pos-referencia, .pos-banco, .pos-fecha-cheque', recalcular);
                // Al perder el foco el importe queda con 2 decimales (o vacío).
                $tabla.on('blur', '.pos-monto', function () {
                    const n = Puro.normalizarImporte(this.value);
                    this.value = n > 0 ? n.toFixed(2) : '';
                    recalcular();
                });

                $('.pos-billete').on('click', function () {
                    const $monto = $filaEfectivo().find('.pos-monto');
                    const valor = Puro.sumarBillete($monto.val(), Number(this.getAttribute('data-valor')), efectivoPrecargado);
                    efectivoPrecargado = false;
                    $monto.val(valor.toFixed(2));
                    recalcular();
                    $monto.trigger('focus');   // Enter después de un billete confirma (no repite el billete)
                });

                $('#posBtnExacto').on('click', function () {
                    const otros = leerPagos().filter(p => !Puro.mismoCodigo(p.codigo, config.formaEfectivo))
                        .reduce((s, p) => s + Puro.normalizarImporte(p.monto), 0);
                    const $monto = $filaEfectivo().find('.pos-monto');
                    const valor = Puro.efectivoExacto(Lista.total(), otros);
                    efectivoPrecargado = false;
                    $monto.val(valor > 0 ? valor.toFixed(2) : '');
                    recalcular();
                    $monto.trigger('focus');
                });

                $('#posBtnLimpiarEfectivo').on('click', function () {
                    const $monto = $filaEfectivo().find('.pos-monto');
                    efectivoPrecargado = false;
                    $monto.val('');
                    recalcular();
                    $monto.trigger('focus');
                });

                $('#posBtnConfirmar').on('click', confirmar);
                $('#posBtnCobrar').on('click', abrir);

                const $modal = $('#posModalCobro');
                $modal.on('hide.bs.modal', function (e) {
                    if (enviando) e.preventDefault();   // no se cierra mientras se registra la venta
                });
                $modal.on('shown.bs.modal', function () {
                    const $monto = $filaEfectivo().find('.pos-monto');
                    ($monto.length ? $monto : $filas().find('.pos-monto').first()).trigger('focus').trigger('select');
                });
            }

            return { iniciar, abrir, confirmar, enviando: () => enviando };
        })();

        // =================================================================================================
        // Ticket
        // =================================================================================================
        const Ticket = (function () {
            let modo = 'venta';

            function mostrar(html, nuevoModo) {
                modo = nuevoModo;
                $('#ticketImprimible').html(html);   // parcial _Ticket renderizado (y codificado) por el servidor
                $('#posModalTicketTitulo').text(modo === 'venta' ? 'Venta registrada' : 'Reimpresión del ticket');
                $('#posBtnTicketCerrar').html(modo === 'venta'
                    ? 'Nueva venta <span class="pos-atajo">Enter</span>'
                    : 'Cerrar <span class="pos-atajo">Enter</span>');
                modal('posModalTicket').show();
            }

            async function cargar(factura, nuevoModo) {
                let r = null;
                try {
                    r = await $.get('/Pos/Ticket', { factura });
                } catch (e) {
                    r = null;
                }
                // HTML del parcial _Ticket; cualquier otro HTML (p. ej. la página de inicio de sesión) no es un ticket.
                if (typeof r === 'string' && r.indexOf('pos-ticket') >= 0) {
                    mostrar(r, nuevoModo);
                } else if (typeof r === 'string') {
                    avisarError(nuevoModo === 'venta'
                        ? `La venta se registró, pero no se pudo cargar el ticket. ${Puro.MENSAJE_SESION_EXPIRADA} Luego reimprímelo desde «Ventas del día».`
                        : Puro.MENSAJE_SESION_EXPIRADA);
                } else if (nuevoModo === 'venta') {
                    avisarError(`La venta se registró, pero no se pudo cargar el ticket${r && r.mensaje ? ': ' + r.mensaje : ''}. Reimprímelo desde «Ventas del día».`);
                } else {
                    avisarError((r && r.mensaje) || 'No se pudo cargar el ticket.');
                }
            }

            function iniciar() {
                $('#posBtnImprimir').on('click', () => global.print());
                $('#posBtnTicketCerrar').on('click', () => modal('posModalTicket').hide());
                $('#posModalTicket').on('show.bs.modal', () => { mostradoEn = Date.now(); });
                $('#posModalTicket').on('shown.bs.modal', () => {
                    mostradoEn = Date.now();
                    $('#posBtnTicketCerrar').trigger('focus');
                });
                $('#posModalTicket').on('hidden.bs.modal', () => $('#ticketImprimible').empty());
            }

            let mostradoEn = 0;
            /** Un Enter rezagado del cobro no debe cerrar el ticket recién abierto (≈ 400 ms tras mostrarse). */
            const recienMostrado = () => Date.now() - mostradoEn < 400;

            return { iniciar, mostrar, cargar, recienMostrado, cerrar: () => modal('posModalTicket').hide(), modo: () => modo };
        })();

        // =================================================================================================
        // Ventas del día
        // =================================================================================================
        const VentasDelDia = (function () {
            async function cargar() {
                const $estado = $('#posVentasDiaEstado');
                const $cuerpo = $('#posVentasDiaCuerpo');
                $estado.text('Cargando...');
                $cuerpo.empty();
                let r = null;
                try {
                    r = await $.get('/Pos/VentasDelDia');
                } catch (e) {
                    r = null;
                }
                if (r !== null && !Puro.esRespuestaApi(r)) {
                    $estado.text(Puro.MENSAJE_SESION_EXPIRADA);
                    return;
                }
                if (!r || !r.resultado) {
                    $estado.text((r && r.mensaje) || 'No se pudieron cargar las ventas del día.');
                    return;
                }
                const ventas = Array.isArray(r.dato) ? r.dato : [];
                $estado.text(ventas.length ? `${ventas.length} venta(s) hoy.` : 'Todavía no hay ventas hoy.');
                $cuerpo.html(ventas.map(Puro.htmlVentaDelDia).join(''));
            }

            function iniciar() {
                $('#posBtnVentasDia').on('click', () => {
                    if (!confirmarEdicionPendiente()) return;
                    modal('posModalVentasDia').show();
                    cargar();
                });
                $('#posVentasDiaCuerpo').on('click', '.pos-reimprimir', function () {
                    const factura = Number(this.getAttribute('data-factura'));
                    cerrarModalY('posModalVentasDia', () => Ticket.cargar(factura, 'reimpresion'));
                });
            }

            return { iniciar };
        })();

        // =================================================================================================
        // Nueva venta, pantalla completa y atajos
        // =================================================================================================
        function nuevaVenta() {
            if (Cobro.enviando()) return;
            if (!Lista.hayLineas()) {
                Buscador.limpiar();
                Cliente.restablecer();
                enfocarBuscador();
                return;
            }
            // Diferido: que la tecla Esc que lo abrió no lo cierre en el acto.
            setTimeout(async () => {
                const r = await Swal.fire({
                    icon: 'warning',
                    title: '¿Descartar la venta en curso?',
                    text: 'Se quitarán todos los artículos de la lista.',
                    showCancelButton: true,
                    confirmButtonText: 'Descartar',
                    cancelButtonText: 'Seguir con la venta',
                    confirmButtonColor: '#dc3545',
                    focusCancel: true
                });
                if (r.isConfirmed) {
                    Lista.vaciar();
                    Cliente.restablecer();
                    Buscador.limpiar();
                }
                enfocarBuscador();
            }, 0);
        }

        $('#posBtnNuevaVenta').on('click', nuevaVenta);

        $('#posBtnPantallaCompleta').on('click', function () {
            try {
                if (document.fullscreenElement) document.exitFullscreen();
                else document.documentElement.requestFullscreen();
            } catch (e) { /* el navegador no lo permite: se ignora */ }
        });

        const Atajos = (function () {
            const esBoton = el => el && (el.tagName === 'BUTTON' || el.tagName === 'A');

            function alPresionar(e) {
                const tecla = e.key;
                const esAtajo = tecla === 'F2' || tecla === 'F4' || tecla === 'F9';
                // Alt+F4, Ctrl+F4, Ctrl+F2... son del navegador o del sistema: no abren nada aquí.
                if (esAtajo && (e.altKey || e.ctrlKey || e.metaKey)) return;
                if (esAtajo) e.preventDefault();
                if (global.Swal && Swal.isVisible()) return;
                if (ventanaLotesAbierta()) {
                    if (tecla === 'Escape') e.preventDefault();   // la ventana lo maneja si tiene el foco
                    return;
                }

                const abierto = document.querySelector('#posApp .modal.show');
                if (abierto || modalesAbiertos > 0) {
                    const id = abierto ? abierto.id : '';
                    if (id === 'posModalCobro' && (tecla === 'F9' || (tecla === 'Enter' && !esBoton(e.target)))) {
                        e.preventDefault();
                        Cobro.confirmar();
                    } else if (id === 'posModalTicket' && tecla === 'Enter') {
                        if (Ticket.recienMostrado()) {
                            e.preventDefault();   // Enter rezagado del cobro: ni siquiera activa el botón enfocado
                        } else if (!esBoton(e.target)) {
                            e.preventDefault();
                            Ticket.cerrar();
                        }
                    }
                    return;   // Esc lo maneja Bootstrap (cierra el modal)
                }

                if (tecla === 'F2') {
                    confirmarEdicionPendiente();
                    enfocarBuscador(true);
                } else if (tecla === 'F4') {
                    Cliente.abrir();
                } else if (tecla === 'F9') {
                    Cobro.abrir();
                } else if (tecla === 'Escape') {
                    e.preventDefault();
                    if (Buscador.visibles()) {
                        Buscador.ocultar();
                        enfocarBuscador();
                    } else {
                        nuevaVenta();
                    }
                }
            }

            return { iniciar: () => document.addEventListener('keydown', alPresionar) };
        })();

        Cliente.iniciar();
        Lista.iniciar();
        Buscador.iniciar();
        Rapidos.iniciar();
        Cobro.iniciar();
        Ticket.iniciar();
        VentasDelDia.iniciar();
        Atajos.iniciar();
        enfocarBuscador();
    });
})(typeof window !== 'undefined' ? window : globalThis);
