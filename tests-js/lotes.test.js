const test = require('node:test');
const assert = require('node:assert/strict');
const L = require('../Web.UI/wwwroot/js/lotes.js');

test('la opcion del filtro concuerda en singular y plural', () => {
    assert.equal(L.etiquetaFiltroVencimiento('0'), 'Vencen hoy');
    assert.equal(L.etiquetaFiltroVencimiento('1'), 'Vencen en 1 día');
    assert.equal(L.etiquetaFiltroVencimiento('45'), 'Vencen en 45 días');
});

test('por vencer lo decide el aviso de la API, no un numero fijo de dias', () => {
    assert.equal(L.distintivoVencimiento({ avisoVencimiento: 'POR_VENCER', diasParaVencer: 45 }).texto, '45 d');
    assert.equal(L.distintivoVencimiento({ avisoVencimiento: null, diasParaVencer: 20 }), null);
    assert.equal(L.distintivoVencimiento({ vencido: true }).texto, 'Vencido');
});
