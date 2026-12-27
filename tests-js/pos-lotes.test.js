const test = require('node:test');
const assert = require('node:assert/strict');
const Puro = require('../Web.UI/wwwroot/js/pos.js');

const art = { codigo: 'A', nombre: 'Art', precio: 10, existencias: 5, inventariable: true, gestLote: true };
const unaLinea = () => Puro.agregarArticulo([], art);
const conLotes = () => {
    const l = unaLinea();
    l[0].lotes = [{ codLote: 'L1', cantidad: 1 }];
    return l;
};

test('cambiar la cantidad descarta los lotes elegidos', () => {
    assert.equal(Puro.cambiarCantidad(conLotes(), 'A', 2)[0].lotes, undefined);
});

test('confirmar la misma cantidad conserva los lotes', () => {
    assert.deepEqual(Puro.cambiarCantidad(conLotes(), 'A', '1')[0].lotes, [{ codLote: 'L1', cantidad: 1 }]);
});

test('sumar otra unidad del mismo articulo descarta los lotes', () => {
    const l = Puro.agregarArticulo(conLotes(), art);
    assert.equal(l[0].cantidad, 2);
    assert.equal(l[0].lotes, undefined);
});

test('restar una unidad descarta los lotes; si no puede restar los conserva', () => {
    const l = Puro.cambiarCantidad(unaLinea(), 'A', 2);
    l[0].lotes = [{ codLote: 'L1', cantidad: 2 }];
    assert.equal(Puro.restarUno(l, 'A')[0].lotes, undefined);
    assert.ok(Puro.restarUno(conLotes(), 'A')[0].lotes);
});

test('la solicitud solo lleva lotes cuando se eligieron', () => {
    const l = unaLinea();
    assert.equal('lotes' in Puro.componerSolicitud('C', 'CF', l, []).lineas[0], false);
    l[0].lotes = [];
    assert.equal('lotes' in Puro.componerSolicitud('C', 'CF', l, []).lineas[0], false);
    l[0].lotes = [{ codLote: 'L1', cantidad: 1, fechaVencimiento: '2027-06-30', notas: null }];
    assert.deepEqual(Puro.componerSolicitud('C', 'CF', l, []).lineas[0].lotes, [{ codLote: 'L1', cantidad: 1 }]);
});

test('fijarLotes guarda lo elegido solo si la cantidad sigue siendo la misma', () => {
    const elegidos = [{ codLote: 'L1', cantidad: 1 }];
    assert.deepEqual(Puro.fijarLotes(unaLinea(), 'A', elegidos, 1)[0].lotes, elegidos);
    assert.equal(Puro.fijarLotes(Puro.cambiarCantidad(unaLinea(), 'A', 2), 'A', elegidos, 1)[0].lotes, undefined);
});

test('fijarLotes sin lotes devuelve la linea a automatico', () => {
    assert.equal('lotes' in Puro.fijarLotes(conLotes(), 'A', [], 1)[0], false);
});

test('la linea con lote muestra el boton', () => {
    const html = Puro.htmlLinea(unaLinea()[0], 12);
    assert.match(html, /pos-lotes/);
    assert.match(html, /Lotes: automático/);
});

test('el boton resume los lotes elegidos y escapa el numero', () => {
    const l = unaLinea()[0];
    l.lotes = [{ codLote: 'L1', cantidad: 2 }, { codLote: '<b>', cantidad: 0.5 }];
    const html = Puro.htmlLinea(l, 12);
    assert.match(html, /L1 ×2, &lt;b&gt; ×0\.5/);
    assert.doesNotMatch(html, /<b>/);
});

test('un articulo sin lotes no muestra el boton', () => {
    assert.doesNotMatch(Puro.htmlLinea(Puro.agregarArticulo([], { ...art, gestLote: false })[0], 12), /pos-lotes/);
});

test('fechaIso usa la fecha local', () => {
    assert.equal(Puro.fechaIso(new Date(2026, 0, 5, 23, 30)), '2026-01-05');
});

test('la linea con lote pinta el aviso de vencimiento escapado bajo el boton', () => {
    const html = Puro.htmlLinea(unaLinea()[0], 12, 'Lote <b> vence hoy');
    assert.match(html, /pos-lotes[\s\S]*pos-aviso-lotes[^>]*>Lote &lt;b&gt; vence hoy</);
    assert.match(Puro.htmlLinea(unaLinea()[0], 12), /pos-aviso-lotes[^>]*><\/div>/);
});

test('claveAviso cambia con la cantidad, el almacen, la fecha o los lotes elegidos', () => {
    const l = unaLinea()[0];
    const base = Puro.claveAviso(l, '01', '2026-12-26');
    assert.equal(Puro.claveAviso({ ...l }, '01', '2026-12-26'), base);
    assert.notEqual(Puro.claveAviso({ ...l, cantidad: 2 }, '01', '2026-12-26'), base);
    assert.notEqual(Puro.claveAviso(l, '02', '2026-12-26'), base);
    assert.notEqual(Puro.claveAviso(l, '01', '2026-12-27'), base);
    assert.notEqual(Puro.claveAviso(conLotes()[0], '01', '2026-12-26'), base);
});

test('mientras se vuelve a pedir el aviso se mantiene el anterior', () => {
    assert.equal(Puro.avisoVisible(undefined, 'L1 por vencer'), 'L1 por vencer');
    assert.equal(Puro.avisoVisible(null, 'L1 por vencer'), 'L1 por vencer');
    assert.equal(Puro.avisoVisible('', 'L1 por vencer'), '');
    assert.equal(Puro.avisoVisible('L2 vencido', 'L1 por vencer'), 'L2 vencido');
    assert.equal(Puro.avisoVisible(undefined, undefined), '');
});
