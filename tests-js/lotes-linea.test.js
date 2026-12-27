const test = require('node:test');
const assert = require('node:assert/strict');
const L = require('../Web.UI/wwwroot/js/lotes-linea.js');

test('normalizarCodigo recorta y pasa a mayúsculas', () => {
    assert.equal(L.normalizarCodigo('  l-101 '), 'L-101');
    assert.equal(L.normalizarCodigo(null), '');
});

test('resumen lista «lote ×cantidad» separado por comas', () => {
    assert.equal(L.resumen([{ codLote: 'L-101', cantidad: 5 }, { codLote: 'L-102', cantidad: 3.5 }]), 'L-101 ×5, L-102 ×3.5');
    assert.equal(L.resumen([]), '');
    assert.equal(L.resumen(null), '');
});

test('sumar evita errores de coma flotante', () => {
    assert.equal(L.sumar([{ cantidad: 0.1 }, { cantidad: 0.2 }]), 0.3);
});

test('validarEntrada exige número, cantidad positiva, suma exacta y sin repetidos', () => {
    const ok = [{ codLote: 'a1', cantidad: 4 }, { codLote: 'A2', cantidad: 6 }];
    assert.equal(L.validarEntrada(ok, 10), null);
    assert.match(L.validarEntrada([], 10), /al menos un lote/i);
    assert.match(L.validarEntrada([{ codLote: '', cantidad: 10 }], 10), /número de lote/i);
    assert.match(L.validarEntrada([{ codLote: 'A1', cantidad: 0 }], 10), /mayor que cero/i);
    assert.match(L.validarEntrada([{ codLote: 'A1', cantidad: 4 }, { codLote: 'a1', cantidad: 6 }], 10), /repetido/i);
    assert.match(L.validarEntrada([{ codLote: 'A1', cantidad: 4 }], 10), /suma de los lotes \(4\).*cantidad de la línea \(10\)/i);
    assert.match(L.validarEntrada([{ codLote: 'X'.repeat(37), cantidad: 10 }], 10), /36/);
    assert.match(L.validarEntrada([{ codLote: 'A1', cantidad: 10, fechaFabricacion: '2026-06-02', fechaVencimiento: '2026-06-01' }], 10), /vencimiento/i);
});

test('validarSalida acepta lista vacía (el servidor propone) pero no sumas distintas', () => {
    assert.equal(L.validarSalida([], 10), null);
    assert.equal(L.validarSalida([{ codLote: 'A1', cantidad: 10 }], 10), null);
    assert.match(L.validarSalida([{ codLote: 'A1', cantidad: 9 }], 10), /suma de los lotes/i);
    assert.match(L.validarSalida([{ codLote: 'A1', cantidad: -1 }], 10), /mayor que cero/i);
});

test('validarDisponible avisa del lote que saca más de lo que hay', () => {
    assert.equal(L.validarDisponible([{ codLote: 'A1', cantidad: 5, disponible: 5 }, { codLote: 'A2', cantidad: '', disponible: 1 }]), null);
    assert.match(L.validarDisponible([{ codLote: 'A1', cantidad: '6', disponible: 5 }]), /A1.*disponible 5.*requerido 6/i);
    assert.equal(L.validarDisponible(null), null);
});

test('buscarExistente encuentra el lote por número sin distinguir mayúsculas ni espacios', () => {
    const existentes = [{ codLote: 'L-101', fechaVencimiento: '2027-01-31T00:00:00' }];
    assert.equal(L.buscarExistente(' l-101 ', existentes), existentes[0]);
    assert.equal(L.buscarExistente('L-1', existentes), null);
    assert.equal(L.buscarExistente('', [{ codLote: '' }]), null);
    assert.equal(L.buscarExistente('L-101', null), null);
});

test('firmaLinea cambia con el artículo, el almacén o la cantidad base', () => {
    const base = L.firmaLinea('A', '01', 10);
    assert.equal(L.firmaLinea('A', '01', '10.0'), base);
    assert.notEqual(L.firmaLinea('B', '01', 10), base);
    assert.notEqual(L.firmaLinea('A', '02', 10), base);
    assert.notEqual(L.firmaLinea('A', '01', 12), base);
    assert.equal(L.firmaLinea(null, undefined, 0), L.firmaLinea('', '', 0));
});

test('filasSalida une los lotes disponibles con lo elegido y descarta lo que no se puede sacar', () => {
    const disponibles = [
        { codLote: 'L-1', disponible: 5, fechaVencimiento: '2027-01-31T00:00:00', estado: 'L', vencido: false },
        { codLote: 'L-2', disponible: 4, fechaVencimiento: null, estado: 'B', vencido: false },
        { codLote: 'L-3', disponible: 3, fechaVencimiento: '2020-01-01T00:00:00', estado: 'L', vencido: true }
    ];
    const elegidos = [{ codLote: 'l-1', cantidad: 2 }, { codLote: 'L-2', cantidad: 1 }, { codLote: 'L-3', cantidad: 1 }];
    const sin = L.filasSalida(disponibles, elegidos, false);
    assert.deepEqual(sin.map(f => f.cantidad), [2, '', '']);
    assert.deepEqual(sin.map(f => f.inactivo), [false, true, true]);
    assert.equal(sin[0].fechaVencimiento, '2027-01-31');
    const forzando = L.filasSalida(disponibles, elegidos, true);
    assert.deepEqual(forzando.map(f => f.inactivo), [false, true, false]);
    assert.deepEqual(forzando.map(f => f.cantidad), [2, '', 1]);
    assert.deepEqual(L.filasSalida(null, null, false), []);
});

test('filasSalida en una devolución deja elegir vencidos y bloqueados', () => {
    const disponibles = [
        { codLote: 'L-2', disponible: 4, fechaVencimiento: null, estado: 'B', vencido: false },
        { codLote: 'L-3', disponible: 3, fechaVencimiento: '2020-01-01T00:00:00', estado: 'L', vencido: true }
    ];
    const filas = L.filasSalida(disponibles, [{ codLote: 'L-2', cantidad: 1 }, { codLote: 'L-3', cantidad: 2 }], false, true);
    assert.deepEqual(filas.map(f => f.inactivo), [false, false]);
    assert.deepEqual(filas.map(f => f.cantidad), [1, 2]);
    assert.deepEqual(filas.map(f => [f.bloqueado, f.vencido]), [[true, false], [false, true]]);
});

test('validarEntrada en una devolución del cliente acepta un lote vencido', () => {
    const vencido = [{ codLote: 'L-3', cantidad: 2, fechaFabricacion: '2019-01-01', fechaVencimiento: '2020-01-01' }];
    assert.equal(L.validarEntrada(vencido, 2, 15), null);
    assert.equal(L.validarEntrada(vencido, 2, null), null);
});

test('validarEntrada en una devolución sin factura base exige los lotes', () => {
    assert.match(L.validarEntrada([], 2, null), /al menos un lote/i);
    assert.match(L.validarEntrada([], 2), /al menos un lote/i);
    assert.match(L.validarEntrada([], 2, 0), /al menos un lote/i);
});

test('validarEntrada en una devolución con factura base admite no indicar lotes, pero valida los indicados', () => {
    assert.equal(L.validarEntrada([], 2, 15), null);
    assert.equal(L.validarEntrada(null, 2, 15), null);
    assert.match(L.validarEntrada([{ codLote: 'L-1', cantidad: 1 }], 2, 15), /suma de los lotes/i);
    assert.match(L.validarEntrada([{ codLote: '', cantidad: 2 }], 2, 15), /número de lote/i);
});

test('firmaLinea cambia con la factura base de la devolución', () => {
    const base = L.firmaLinea('A', '01', 10, 15);
    assert.equal(L.firmaLinea('A', '01', 10, '15'), base);
    assert.notEqual(L.firmaLinea('A', '01', 10, 16), base);
    assert.notEqual(L.firmaLinea('A', '01', 10, null), base);
    assert.equal(L.firmaLinea('A', '01', 10, null), L.firmaLinea('A', '01', 10));
});

// La parte de la pantalla, con lo mínimo de jQuery y App para ejercitar aplicar, cargarLinea y abrir.
function pantalla(extra) {
    const ruta = require.resolve('../Web.UI/wwwroot/js/lotes-linea.js');
    const campos = { '#detCodArticulo': 'A1', '#detCodAlmacen': '01' };
    const manejadores = {};
    const estado = { base: 15, ventana: null, pedidos: [] };
    const $ = s => {
        if (s === global.document) return { on: (ev, selector, fn) => { manejadores[selector] = fn; } };
        const q = { val: () => campos[s] ?? '', text: () => q, attr: () => q, toggleClass: () => q, data: () => false, hasClass: () => true };
        return q;
    };
    $.ajax = async o => {
        estado.pedidos.push(o);
        return o.url === '/Lotes/Propuesta'
            ? { resultado: true, dato: { lotes: [{ codLote: 'VENTA', cantidad: 3 }], faltante: 0 } }
            : { resultado: true, dato: [] };
    };
    Object.assign(global, { window: global, document: {}, $, App: { mostrarError: assert.fail } });
    delete require.cache[ruta];
    require(ruta);
    global.App.ventanaLotes = v => { estado.ventana = v; };
    estado.lotes = global.App.lotesDeLinea({
        modo: 'entrada', tabla: '#t', campoAlmacen: '#detCodAlmacen', propiedadAlmacen: 'CodAlmacen',
        cantidadBase: () => 3, lineas: () => [], devolucionCliente: () => estado.base, ...extra
    });
    estado.abrir = async () => {
        estado.ventana = null;
        manejadores['#btnLotesLinea'].call({});
        await new Promise(r => setImmediate(r));
        return estado.ventana;
    };
    estado.cerrar = () => { for (const n of ['window', 'document', '$', 'App', 'LotesLinea']) delete global[n]; delete require.cache[ruta]; };
    return estado;
}

const linea = extra => ({ CodArticulo: 'A1', CodAlmacen: '01', _cantidadBase: 3, _gestLote: true, ...extra });

test('los lotes de una factura base no sirven al cambiarla o quitarla', async () => {
    const p = pantalla();
    try {
        p.lotes.alElegirArticulo({ gestLote: 'S' });
        (await p.abrir()).onAceptar([{ codLote: 'VENTA', cantidad: 3 }]);
        const guardada = linea();
        assert.equal(p.lotes.aplicar(guardada), null);
        assert.equal(guardada._facturaBase, 15);
        assert.equal(guardada.Lotes.length, 1);
        for (const otra of [16, null]) {
            p.base = otra;
            const nueva = linea();
            assert.match(p.lotes.aplicar(nueva), /factura base/i);
            assert.equal(nueva.Lotes, undefined);
            // Al editar la línea guardada con otra base, se compara con la base con la que se eligieron.
            p.lotes.cargarLinea(guardada);
            assert.match(p.lotes.aplicar(linea()), /factura base/i);
        }
        p.base = 15;
        p.lotes.cargarLinea(guardada);
        assert.equal(p.lotes.aplicar(linea()), null);
    } finally { p.cerrar(); }
});

test('la propuesta de la venta solo se precarga si no hay nada escrito', async () => {
    const p = pantalla();
    try {
        p.lotes.alElegirArticulo({ gestLote: 'S' });
        const primera = await p.abrir();
        assert.deepEqual(primera.lotes.map(l => l.codLote), ['VENTA']);
        primera.onAceptar([{ codLote: 'MIO', cantidad: 3 }]);
        p.base = 16;
        p.pedidos.length = 0;
        const segunda = await p.abrir();
        assert.deepEqual(segunda.lotes.map(l => l.codLote), ['MIO']);
        assert.deepEqual(p.pedidos.map(x => x.url), ['/Lotes/Existentes']);
    } finally { p.cerrar(); }
});

test('si la factura base cambia mientras carga, la ventana no se abre', async () => {
    const p = pantalla();
    try {
        p.lotes.alElegirArticulo({ gestLote: 'S' });
        const ajax = global.$.ajax;
        global.$.ajax = async o => { p.base = 16; return ajax(o); };
        assert.equal(await p.abrir(), null);
    } finally { p.cerrar(); }
});

test('sin devolución del cliente la línea no guarda factura base', () => {
    const p = pantalla({ devolucionCliente: undefined });
    try {
        p.lotes.alElegirArticulo({ gestLote: 'S' });
        const l = linea();
        assert.match(p.lotes.aplicar(l), /al menos un lote/i);
        assert.equal('_facturaBase' in l, false);
    } finally { p.cerrar(); }
});

// La propuesta depende de la factura base; las filas aceptadas salen de la ventana ya normalizadas.
function conPropuestaPorBase() {
    const p = pantalla();
    global.$.ajax = async o => {
        p.pedidos.push(o);
        return o.url === '/Lotes/Propuesta'
            ? { resultado: true, dato: { lotes: [{ codLote: `VENTA-${o.data.facturaBase}`, cantidad: 3, fechaVencimiento: '2027-01-31T00:00:00' }], faltante: 0 } }
            : { resultado: true, dato: [] };
    };
    p.aceptar = ventana => ventana.onAceptar(ventana.lotes.map(l => ({
        codLote: l.codLote, cantidad: l.cantidad, fechaFabricacion: null,
        fechaVencimiento: l.fechaVencimiento ? l.fechaVencimiento.substring(0, 10) : null, notas: null
    })));
    p.codigos = async () => (await p.abrir()).lotes.map(l => l.codLote);
    return p;
}

test('una propuesta aceptada sin cambios no reaparece al cambiar la factura base', async () => {
    const p = conPropuestaPorBase();
    try {
        p.lotes.alElegirArticulo({ gestLote: 'S' });
        p.aceptar(await p.abrir());
        p.aceptar(await p.abrir()); // reabrir con la misma base y aceptar no la convierte en escrita
        const guardada = linea();
        assert.equal(p.lotes.aplicar(guardada), null);
        p.lotes.alElegirArticulo(null);
        p.lotes.cargarLinea(guardada);
        p.base = 16;
        assert.deepEqual(await p.codigos(), ['VENTA-16']);
        p.base = null;
        p.pedidos.length = 0;
        assert.deepEqual(await p.codigos(), []);
        assert.deepEqual(p.pedidos.map(x => x.url), ['/Lotes/Existentes']);
        p.base = 15;
        assert.deepEqual(await p.codigos(), ['VENTA-15']);
    } finally { p.cerrar(); }
});

test('una propuesta editada se conserva al cambiar la factura base', async () => {
    const p = conPropuestaPorBase();
    try {
        p.lotes.alElegirArticulo({ gestLote: 'S' });
        p.aceptar(await p.abrir());
        (await p.abrir()).onAceptar([{ codLote: 'VENTA-15', cantidad: 2 }, { codLote: 'OTRO', cantidad: 1 }]);
        const guardada = linea();
        assert.equal(p.lotes.aplicar(guardada), null);
        p.lotes.cargarLinea(guardada);
        p.base = 16;
        assert.deepEqual(await p.codigos(), ['VENTA-15', 'OTRO']);
    } finally { p.cerrar(); }
});

test('lo escrito igual a la propuesta de otra base ya cuenta como escrito', async () => {
    const p = conPropuestaPorBase();
    try {
        p.lotes.alElegirArticulo({ gestLote: 'S' });
        p.aceptar(await p.abrir());
        p.base = null;
        (await p.abrir()).onAceptar([{ codLote: 'VENTA-15', cantidad: 3, fechaVencimiento: '2027-01-31' }]);
        const guardada = linea();
        assert.equal(p.lotes.aplicar(guardada), null);
        assert.equal(guardada._precargaBase, null);
        p.lotes.cargarLinea(guardada);
        p.base = 16;
        assert.deepEqual(await p.codigos(), ['VENTA-15']);
    } finally { p.cerrar(); }
});

test('textoAviso: lotes elegidos se buscan en los disponibles', () => {
    const disponibles = [
        { codLote: 'A', diasParaVencer: 12, avisoVencimiento: 'POR_VENCER' },
        { codLote: 'B', diasParaVencer: -3, avisoVencimiento: 'VENCIDO' },
        { codLote: 'C', diasParaVencer: 200, avisoVencimiento: null }
    ];
    assert.deepStrictEqual(L.textoAviso([{ codLote: 'a' }, { codLote: 'B' }, { codLote: 'C' }], [], disponibles),
        ['Lote A vence en 12 días', 'Lote B está vencido']);
});

test('textoAviso: sin elegidos usa la propuesta, con hoy y mañana', () => {
    const propuesta = [
        { codLote: 'H', diasParaVencer: 0, avisoVencimiento: 'POR_VENCER' },
        { codLote: 'M', diasParaVencer: 1, avisoVencimiento: 'POR_VENCER' }
    ];
    assert.deepStrictEqual(L.textoAviso([], propuesta, []), ['Lote H vence hoy', 'Lote M vence mañana']);
});

test('textoAviso: sin datos o con un elegido que no está disponible no avisa', () => {
    assert.deepStrictEqual(L.textoAviso(null, null, null), []);
    assert.deepStrictEqual(L.textoAviso([{ CodLote: 'X' }], [{ codLote: 'H', avisoVencimiento: 'VENCIDO' }], []), []);
});

test('sumarRetenidos devuelve a la disponibilidad lo que la línea guardada ya tiene', () => {
    const disponibles = [{ codLote: 'L-1', disponible: 5, estado: 'L', vencido: false }];
    const retenidos = [{ codLote: 'l-1', cantidad: 2 }, { codLote: 'L-0', cantidad: 3, fechaVencimiento: '2020-01-01T00:00:00' }];
    const r = L.sumarRetenidos(disponibles, retenidos, '2026-12-26');
    assert.deepEqual(r.map(d => [d.codLote, d.disponible, d.retenido, d.vencido]), [['L-1', 7, 2, false], ['L-0', 3, 3, true]]);
    assert.equal(r[1].avisoVencimiento, 'VENCIDO');
    assert.equal(disponibles[0].disponible, 5); // no cambia la lista recibida
    assert.deepEqual(L.sumarRetenidos(disponibles, [], '2026-12-26'), disponibles);
});

test('filasSalida deja conservar lo retenido aunque el lote esté vencido o bloqueado, pero no sacar más', () => {
    const disponibles = [
        { codLote: 'V', disponible: 9, retenido: 2, estado: 'L', vencido: true },
        { codLote: 'B', disponible: 9, retenido: 1, estado: 'B', vencido: false }
    ];
    const elegidos = [{ codLote: 'V', cantidad: 2 }, { codLote: 'B', cantidad: 1 }];
    const sin = L.filasSalida(disponibles, elegidos, false);
    assert.deepEqual(sin.map(f => [f.inactivo, f.disponible, f.cantidad]), [[false, 2, 2], [false, 1, 1]]);
    // Con permiso, del vencido se puede sacar más; del bloqueado no.
    assert.deepEqual(L.filasSalida(disponibles, elegidos, true).map(f => f.disponible), [9, 1]);
});

test('repartoRetenido conserva primero lo que vence antes, hasta la cantidad', () => {
    const retenidos = [
        { codLote: 'SIN', cantidad: 2, fechaVencimiento: null },
        { codLote: 'B', cantidad: 2, fechaVencimiento: '2027-06-01' },
        { codLote: 'A', cantidad: 2, fechaVencimiento: '2027-01-01' }
    ];
    assert.deepEqual(L.repartoRetenido(retenidos, 3), [{ codLote: 'A', cantidad: 2 }, { codLote: 'B', cantidad: 1 }]);
    assert.equal(L.sumar(L.repartoRetenido(retenidos, 10)), 6);
    assert.deepEqual(L.repartoRetenido([], 3), []);
});

test('unirLotes suma las cantidades del mismo lote', () => {
    assert.deepEqual(L.unirLotes([{ codLote: 'A', cantidad: 2 }], [{ codLote: 'a', cantidad: 1 }, { codLote: 'B', cantidad: 4 }]),
        [{ codLote: 'A', cantidad: 3 }, { codLote: 'B', cantidad: 4 }]);
});
