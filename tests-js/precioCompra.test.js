// Los documentos de compra sugieren el precio de compra; los de venta, el de venta.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const js = nombre => fs.readFileSync(path.join(__dirname, '..', 'Web.UI', 'wwwroot', 'js', `${nombre}.js`), 'utf8');

/** Ejecuta la función aplicarPrecioDeArticulo de un documento y devuelve el precio que puso en la línea. */
async function sugerir(archivo, articulo, precioDeLista) {
    const funcion = js(archivo).match(/async function aplicarPrecioDeArticulo\(a\) \{[\s\S]*?\n    \}/)[0];
    const hecho = { llamadas: [], precio: undefined };
    const contexto = {
        $: () => ({ val: v => { hecho.precio = v; } }),
        App: { resolverPrecioLista: async (...args) => { hecho.llamadas.push(args); return precioDeLista; } },
        listaPrecioSocio: 3, selectorUnidad: null, recalcularLinea() {}
    };
    vm.runInNewContext(`${funcion}; this.fn = aplicarPrecioDeArticulo;`, contexto);
    await contexto.fn(articulo);
    return hecho;
}

const articulo = { codigo: 'A', precioUnitario: 22, precioCompra: 15 };
const COMPRAS = ['pedidoscompra', 'entregascompra', 'facturascompra', 'notascreditocompra', 'notasdebitocompra'];
const VENTAS = ['cotizaciones', 'pedidos', 'entregas', 'facturas', 'notascredito', 'notasdebito', 'ordenesservicio'];

for (const archivo of COMPRAS) {
    test(`${archivo}: sugiere el precio de compra, con la lista del proveedor`, async () => {
        assert.equal((await sugerir(archivo, articulo, null)).precio, 15);
        const conLista = await sugerir(archivo, articulo, 16.5);
        assert.equal(conLista.precio, 16.5);
        assert.deepEqual(conLista.llamadas, [['A', 3, true]]);
    });

    test(`${archivo}: sin precio de compra sugiere 0 y todo recálculo pide precio de compra`, async () => {
        assert.equal((await sugerir(archivo, { codigo: 'A', precioUnitario: 22 }, null)).precio, 0);
        for (const llamada of js(archivo).match(/App\.resolverPrecioLista\([^)]*\)/g)) {
            assert.match(llamada, /, true\)$/);
        }
    });
}

for (const archivo of VENTAS) {
    test(`${archivo}: sigue sugiriendo el precio de venta`, async () => {
        const hecho = await sugerir(archivo, articulo, null);
        assert.equal(hecho.precio, 22);
        assert.equal(hecho.llamadas[0][2], undefined);
    });
}

test('site.js pide a la API el precio de compra solo cuando se indica', async () => {
    const funcion = js('site').match(/resolverPrecioLista: (async function[\s\S]*?\n    \}),/)[1];
    const pedidos = [];
    const contexto = { $: { get: async (url, datos) => { pedidos.push({ ...datos }); return { resultado: true, dato: { precioLista: 9 } }; } } };
    vm.runInNewContext(`this.fn = ${funcion};`, contexto);
    await contexto.fn('A', 3);
    await contexto.fn('A', 3, true);
    assert.deepEqual(pedidos, [{ codigo: 'A', listaPrecio: 3 }, { codigo: 'A', listaPrecio: 3, compra: true }]);
});
