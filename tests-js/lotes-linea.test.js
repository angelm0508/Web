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
