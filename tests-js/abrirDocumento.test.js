// Flecha del inicio hacia un documento: /Facturas?abrir=<entry> (y sus tres equivalentes).
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');

const js = n => fs.readFileSync(path.join(__dirname, '../Web.UI/wwwroot/js', n), 'utf8');

function cargarApp(search) {
    const historial = [];
    const window = { location: { search, pathname: '/Facturas' } };
    const history = { replaceState: (a, b, url) => historial.push(url) };
    const nada = () => new Proxy(function () {}, { get: () => nada(), apply: () => nada() });
    const App = new Function('window', 'history', '$', 'document', 'localStorage',
        js('site.js') + '; return App;')(window, history, nada(), {}, {});
    return { App, historial };
}

test('abre el documento de la URL y la limpia', () => {
    const { App, historial } = cargarApp('?abrir=15');
    const abiertos = [];
    App.abrirDocumentoSiCorresponde(e => abiertos.push(e));
    assert.deepStrictEqual(abiertos, ['15']);
    assert.deepStrictEqual(historial, ['/Facturas']);
});

test('sin ?abrir no hace nada', () => {
    const { App, historial } = cargarApp('');
    App.abrirDocumentoSiCorresponde(() => assert.fail('no debia abrir'));
    assert.deepStrictEqual(historial, []);
});

for (const [archivo, controlador] of [['facturas.js', 'Facturas'], ['facturascompra.js', 'FacturasCompra'],
    ['notasdebito.js', 'NotasDebito'], ['notasdebitocompra.js', 'NotasDebitoCompra']]) {
    test(`${archivo} abre el documento pedido desde el inicio`, () => {
        assert.match(js(archivo), new RegExp(
            `App\\.abrirDocumentoSiCorresponde\\([\\s\\S]{0,200}/${controlador}/FormularioEditar`));
    });
}
