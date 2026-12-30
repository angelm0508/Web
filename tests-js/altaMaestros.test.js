// Alta rápida de fabricante, grupo y grupo de unidad de medida desde el formulario de artículo.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const raiz = path.join(__dirname, '..', 'Web.UI');
const leer = ruta => fs.readFileSync(path.join(raiz, ruta), 'utf8');

/** Carga un script con un jQuery simulado y devuelve sus manejadores y lo que hizo. */
function cargar(archivo, respuesta = { resultado: true, dato: 41 }) {
    const manejadores = new Map();
    const hecho = { eventos: [], modales: [], opciones: [], cambios: 0, html: null };
    const elementoModal = { id: 'la-ventana-del-boton' };
    const select = {
        append(o) { hecho.opciones.push(o); return select; },
        trigger() { hecho.cambios++; return select; }
    };

    function envolver(selector) {
        const api = new Proxy({}, {
            get(_, nombre) {
                if (nombre === 'length') return 0;
                if (nombre === 'on') return (evento, sel, fn) => {
                    if (typeof sel === 'string') manejadores.set(`${evento} ${sel}`, fn);
                    else manejadores.set(`${evento} ${selector}`, sel);
                    return api;
                };
                if (nombre === 'trigger') return (evento, args) => { hecho.eventos.push([evento, args[0]]); return api; };
                if (nombre === 'data') return clave => ({ edicion: false, maestro: selector.maestro })[clave];
                if (nombre === 'closest') return s => (s === '.modal' ? [elementoModal] : envolver('grupo-del-select'));
                if (nombre === 'find') return () => (selector === 'grupo-del-select' ? select : envolver('interno'));
                if (nombre === 'html') return v => { hecho.html = v; return api; };
                if (nombre === 'DataTable') return () => ({ ajax: { reload() {} } });
                if (nombre === 'then') return undefined;
                return () => api;
            }
        });
        return api;
    }

    const $ = selector => {
        if (typeof selector === 'function') return selector();
        return envolver(selector);
    };
    $.get = async () => '<form></form>';

    const contexto = {
        $,
        document: { getElementById: () => null, toString: () => 'document' },
        Option: function (texto, valor, porDefecto, seleccionada) { Object.assign(this, { texto, valor, seleccionada }); },
        bootstrap: {
            Modal: {
                getInstance: el => ({ hide: () => hecho.modales.push(['ocultar', el]) }),
                getOrCreateInstance: el => ({ show: () => hecho.modales.push(['mostrar', el]) })
            }
        },
        App: {
            recolectarFormulario: () => ({ Nombre: 'Nuevo', Codigo: 'N1' }),
            enviarJson: async () => respuesta,
            mostrarError() {}, mostrarExito() {}
        }
    };
    vm.runInNewContext(leer(`wwwroot/js/${archivo}`), contexto);
    return { manejadores, hecho, envolver, elementoModal };
}

const CATALOGOS = [
    ['fabricantes.js', 'click #btnGuardarFabricante', 'fabricante'],
    ['gruposArticulo.js', 'click #btnGuardarGrupoArticulo', 'grupo'],
    ['gruposUnidadMedida.js', 'click #btnGuardarGrupoUnidadMedida', 'grupoMedida']
];

for (const [archivo, evento, maestro] of CATALOGOS) {
    test(`${archivo}: al crear cierra su propia ventana y avisa el registro nuevo`, async () => {
        const { manejadores, hecho, elementoModal } = cargar(archivo);
        await manejadores.get(evento).call('boton');
        assert.deepEqual(hecho.modales, [['ocultar', elementoModal]]);
        assert.deepEqual(JSON.parse(JSON.stringify(hecho.eventos)), [['maestro:creado', { maestro, valor: 41, nombre: 'Nuevo' }]]);
    });

    test(`${archivo}: si el guardado falla no cierra ni avisa`, async () => {
        const { manejadores, hecho } = cargar(archivo, { resultado: false, mensaje: 'x' });
        await manejadores.get(evento).call('boton');
        assert.deepEqual(hecho.modales, []);
        assert.deepEqual(hecho.eventos, []);
    });
}

test('altaMaestros.js: el registro creado queda agregado y seleccionado en la lista del botón', async () => {
    const { manejadores, hecho } = cargar('altaMaestros.js');
    await manejadores.get('click .btn-alta-maestro').call({ maestro: 'grupo' });
    assert.deepEqual(hecho.modales, [['mostrar', '#modalAltaMaestro']]);

    manejadores.get('maestro:creado document')({}, { maestro: 'grupo', valor: 41, nombre: 'Nuevo' });
    assert.equal(hecho.opciones.length, 1);
    assert.deepEqual({ ...hecho.opciones[0] }, { texto: 'Nuevo', valor: 41, seleccionada: true });
    assert.equal(hecho.cambios, 1);
});

test('las dos vistas de artículo llevan los tres botones, la ventana y los scripts', () => {
    for (const vista of ['Views/Articulos/Crear.cshtml', 'Views/Articulos/_Form.cshtml']) {
        const texto = leer(vista);
        for (const maestro of ['fabricante', 'grupo', 'grupoMedida']) {
            assert.ok(texto.includes(`<partial name="_BotonAltaMaestro" model='"${maestro}"' />`), `${vista}: ${maestro}`);
        }
    }
    for (const vista of ['Views/Articulos/Crear.cshtml', 'Views/Articulos/Index.cshtml']) {
        const texto = leer(vista);
        for (const pieza of ['_VentanaAltaMaestro', 'altaMaestros.js', 'fabricantes.js', 'gruposArticulo.js', 'gruposUnidadMedida.js']) {
            assert.ok(texto.includes(pieza), `${vista}: ${pieza}`);
        }
    }
});
