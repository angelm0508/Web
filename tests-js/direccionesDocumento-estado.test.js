// Reglas con estado de direccionesDocumento.js (orden de respuestas, fallos, reintentos) con un jQuery mínimo simulado.
const test = require('node:test');
const assert = require('node:assert/strict');

// --- Dobles ---

function campo(tipo, nombre) {
    return { tipo, nombre, valor: '', opciones: [] };
}

function envolver(el) {
    const api = {
        length: 1,
        0: el,
        val(v) {
            if (v === undefined) return el.valor;
            el.valor = v;
            return api;
        },
        text(v) { el.texto = v; return api; },
        empty() { el.opciones = []; return api; },
        append(o) { el.opciones.push(o[0]); return api; },
        data(k) { return k === 'tipo' ? el.tipo : el.datos[k]; },
        attr(k) { return el.atributos[k]; },
        addClass(c) { el.clases = c; return api; },
        closest() { return envolver({ tipo: el.tipo }); }
    };
    return api;
}

function contenedor(guardadas, socio) {
    const paneles = {};
    for (const tipo of ['ENV', 'FAC']) {
        const campos = {};
        for (const n of ['codigo', 'calle', 'bloque', 'codigoPostal', 'pais', 'departamento', 'municipio']) campos[n] = campo(tipo, n);
        paneles[tipo] = campos;
    }
    const el = { datos: { 'solo-lectura': false }, atributos: { 'data-socio': socio } };
    const eventos = [];
    const registrada = { valor: '' };
    const $c = envolver(el);
    let alCerrar = [];
    const modal = {
        off() { alCerrar = []; return modal; },
        on(nombre, fn) { if (nombre.startsWith('hide.bs.modal')) alCerrar.push(fn); return modal; }
    };
    Object.assign($c, {
        paneles,
        closest: () => modal,
        cerrarModal: () => alCerrar.forEach(fn => fn()),
        registrada,
        find(selector) {
            const tipo = selector.match(/^\[data-tipo="(\w+)"\]$/);
            if (tipo) {
                return { find: s => envolver(paneles[tipo[1]][s.match(/data-campo="(\w+)"/)[1]]) };
            }
            if (selector.startsWith('script')) return [{ textContent: JSON.stringify(guardadas) }];
            return envolver(registrada);
        },
        off() { eventos.length = 0; return $c; },
        on(nombres, selector, fn) { eventos.push({ nombres, selector, fn }); return $c; },
        escribir(tipo, nombre, valor) {
            const destino = paneles[tipo][nombre];
            destino.valor = valor;
            eventos.filter(e => e.nombres.startsWith('input') && e.selector === '[data-campo]').forEach(e => e.fn.call(destino));
        },
        leerCampo: (tipo, nombre) => paneles[tipo][nombre].valor
    });
    return $c;
}

let peticiones = [];
const errores = [];
const avisos = [];
let confirmar = true;

global.document = { contains: () => true };
global.App = { mostrarError: m => errores.push(m) };
global.Swal = { fire: async o => { avisos.push(o.text); return { isConfirmed: confirmar }; } };
global.jQuery = x => typeof x === 'string' ? envolver({ valor: '' }) : envolver(x);
global.jQuery.get = url => {
    let resolver, rechazar;
    const promesa = new Promise((a, b) => { resolver = a; rechazar = b; });
    peticiones.push({ url, resolver, rechazar });
    return promesa;
};

require('../Web.UI/wwwroot/js/direccionesDocumento.js');
const D = global.App.direccionesDocumento;

const catalogos = { paises: [], departamentos: [], municipios: [] };
const deSocio = c => [{ tipo: 'ENV', codigo: `${c}E`, calle: `${c} envio` }, { tipo: 'FAC', codigo: `${c}F`, calle: `${c} fac` }];
const guardadas = { envio: { codigo: 'G', calle: 'guardada' }, facturacion: null };
const tick = () => new Promise(r => setImmediate(r));

function tomar(parte) {
    const i = peticiones.findIndex(p => p.url.includes(parte));
    assert.notEqual(i, -1, `no hay petición ${parte}`);
    return peticiones.splice(i, 1)[0];
}

/** Abre un formulario con las cargas iniciales ya resueltas. */
async function abrir(socio = 'A', datos = guardadas) {
    peticiones = [];
    errores.length = 0;
    avisos.length = 0;
    confirmar = true;
    const $c = contenedor(datos, socio);
    D.iniciar($c);
    tomar('Catalogos').resolver(catalogos);
    if (socio) tomar('DeSocio').resolver(deSocio(socio));
    await tick();
    return $c;
}

async function fallarCambio($c, socio, status = 502) {
    const p = D.cambiarSocio(socio);
    tomar('DeSocio').rechazar({ status });
    return p;
}

// --- Pruebas ---

test('una respuesta tardia de otro socio se descarta', async () => {
    const $c = await abrir();
    const p1 = D.cambiarSocio('B');
    const r1 = tomar('DeSocio');
    const p2 = D.cambiarSocio('C');
    tomar('DeSocio').resolver(deSocio('C'));
    await tick();
    r1.resolver(deSocio('B'));
    assert.equal(await p2, true);
    assert.equal(await p1, false);
    assert.equal($c.leerCampo('ENV', 'calle'), 'C envio');
});

test('una respuesta del formulario anterior no cuenta ni avisa', async () => {
    await abrir();
    const p = D.cambiarSocio('B');
    const vieja = tomar('DeSocio');
    D.iniciar(contenedor(guardadas, 'A'));
    vieja.resolver(deSocio('B'));
    assert.equal(await p, false);
    assert.equal(errores.length, 0);
});

test('al guardar con un fallo se reintenta y se envian las del socio nuevo', async () => {
    const $c = await abrir();
    await fallarCambio($c, 'B');
    assert.equal(D.leer(), null);
    assert.equal(D.motivo(), 'fallo');

    const p = D.prepararGuardado();
    tomar('DeSocio').resolver(deSocio('B'));
    const r = await p;
    assert.equal(r.continuar, true);
    assert.equal(r.socioReemplazado, true);
    assert.equal(r.direcciones.Envio.Calle, 'B envio');
    assert.equal(avisos.length, 0);
});

test('el reintento no pisa la pestana que el usuario escribio', async () => {
    const $c = await abrir();
    await fallarCambio($c, 'B');
    $c.escribir('ENV', 'calle', 'a mano');
    const p = D.prepararGuardado();
    tomar('DeSocio').resolver(deSocio('B'));
    const r = await p;
    assert.equal(r.direcciones.Envio.Calle, 'a mano');
    assert.equal(r.direcciones.Facturacion.Calle, 'B fac');
});

const DIALOGO_SIN_CAMBIO = 'Las direcciones no se cargaron y no se guardarán. ¿Guardar de todos modos?';
const DIALOGO_OTRO_SOCIO = 'Las direcciones no se cargaron por completo. Se quitarán las del socio anterior y lo que no se ' +
    'pudo cargar no se guardará. ¿Guardar de todos modos?';

/** Guarda con la carga del socio fallando otra vez. */
async function guardarFallando() {
    const p = D.prepararGuardado();
    tomar('DeSocio').rechazar({ status: 502 });
    return p;
}

test('al cambiar de socio las pestanas se vacian antes de que responda', async () => {
    const $c = await abrir();
    D.cambiarSocio('B');
    for (const tipo of ['ENV', 'FAC']) {
        assert.equal($c.leerCampo(tipo, 'calle'), '');
        assert.equal($c.leerCampo(tipo, 'codigo'), '');
    }
    assert.equal($c.registrada.clases, 'd-none');
});

test('en la primera eleccion lo escrito se conserva mientras carga y si falla', async () => {
    const $c = await abrir('', null);
    $c.escribir('ENV', 'calle', 'a mano');
    const p = D.cambiarSocio('B');
    assert.equal($c.leerCampo('ENV', 'calle'), 'a mano');
    tomar('DeSocio').rechazar({ status: 502 });
    await p;
    assert.deepEqual(await guardarFallando(), { continuar: true, direcciones: null, socioReemplazado: false });
    assert.equal(avisos.at(-1), DIALOGO_SIN_CAMBIO);
});

test('si tras cambiar de socio sigue fallando y confirma, se quitan las del anterior', async () => {
    const $c = await abrir();
    await fallarCambio($c, 'B');
    assert.deepEqual(await guardarFallando(),
        { continuar: true, direcciones: { Envio: null, Facturacion: null }, socioReemplazado: true });
    assert.equal(avisos.at(-1), DIALOGO_OTRO_SOCIO);
});

test('al confirmar tras el fallo se envia lo escrito a mano', async () => {
    const $c = await abrir();
    await fallarCambio($c, 'B');
    $c.escribir('ENV', 'calle', 'a mano');
    const r = await guardarFallando();
    assert.equal(r.direcciones.Envio.Calle, 'a mano');
    assert.equal(r.direcciones.Facturacion, null);
    assert.equal(r.socioReemplazado, true);
});

test('si cancela la confirmacion no se guarda', async () => {
    const $c = await abrir();
    await fallarCambio($c, 'B');
    confirmar = false;
    assert.deepEqual(await guardarFallando(), { continuar: false, direcciones: null, socioReemplazado: false });
});

test('si fallo la carga sin cambiar de socio no envia direcciones ni borra el texto', async () => {
    peticiones = [];
    avisos.length = 0;
    confirmar = true;
    D.iniciar(contenedor(guardadas, 'A'));
    tomar('Catalogos').resolver(catalogos);
    tomar('DeSocio').rechazar({ status: 502 });
    await tick();
    assert.deepEqual(await guardarFallando(), { continuar: true, direcciones: null, socioReemplazado: false });
    assert.equal(avisos.at(-1), DIALOGO_SIN_CAMBIO);
});

test('editar tras el fallo y reintentar con exito no mezcla dos socios', async () => {
    const $c = await abrir('A', { envio: { calle: 'A guardada' }, facturacion: { calle: 'A fiscal' } });
    await fallarCambio($c, 'B');
    $c.escribir('ENV', 'bloque', 'B1');
    const p = D.prepararGuardado();
    tomar('DeSocio').resolver(deSocio('B'));
    const r = await p;
    assert.equal(r.direcciones.Envio.Calle, null);
    assert.equal(r.direcciones.Envio.Bloque, 'B1');
    assert.equal(r.direcciones.Facturacion.Calle, 'B fac');
});

for (const exito of [true, false]) {
    test(`cerrar el modal durante el reintento no guarda ni pregunta (reintento ${exito ? 'correcto' : 'fallido'})`, async () => {
        const $c = await abrir();
        await fallarCambio($c, 'B');
        errores.length = 0;
        const p = D.prepararGuardado();
        $c.cerrarModal();
        const peticion = tomar('DeSocio');
        if (exito) peticion.resolver(deSocio('B'));
        else peticion.rechazar({ status: 502 });
        assert.equal((await p).continuar, false);
        assert.equal(avisos.length, 0);
        assert.equal(errores.length, 0);
    });
}

test('elegir otra vez el mismo socio reintenta la carga fallida', async () => {
    const $c = await abrir();
    await fallarCambio($c, 'B');
    const p = D.cambiarSocio('B');
    tomar('DeSocio').resolver(deSocio('B'));
    assert.equal(await p, true);
    assert.equal($c.leerCampo('FAC', 'calle'), 'B fac');
});

test('si fallo la carga inicial, el reintento conserva lo guardado y lo editado', async () => {
    peticiones = [];
    const $c = contenedor(guardadas, 'A');
    D.iniciar($c);
    tomar('Catalogos').rechazar({ status: 502 });
    tomar('DeSocio').rechazar({ status: 502 });
    await tick();
    $c.escribir('ENV', 'bloque', 'B1');

    const p = D.prepararGuardado();
    tomar('Catalogos').resolver(catalogos);
    tomar('DeSocio').resolver(deSocio('A'));
    const r = await p;
    assert.equal(r.socioReemplazado, false);
    assert.equal(r.direcciones.Envio.Calle, 'guardada');
    assert.equal(r.direcciones.Envio.Bloque, 'B1');
});

test('mientras carga, guardar pide esperar', async () => {
    await abrir();
    D.cambiarSocio('B');
    const r = await D.prepararGuardado();
    assert.equal(r.continuar, false);
    assert.equal(avisos.length, 1);
});

test('403 al cambiar de socio vacia las dos pestanas, incluido el nombre', async () => {
    const $c = await abrir();
    assert.equal(await fallarCambio($c, 'B', 403), true);
    assert.equal($c.leerCampo('ENV', 'calle'), '');
    assert.equal($c.leerCampo('ENV', 'codigo'), '');
    assert.equal(errores.length, 0);
    assert.deepEqual((await D.prepararGuardado()), { continuar: true, direcciones: { Envio: null, Facturacion: null }, socioReemplazado: true });
});

test('403 en la primera eleccion conserva lo escrito a mano', async () => {
    const $c = await abrir('', null);
    $c.escribir('ENV', 'calle', 'a mano');
    assert.equal(await fallarCambio($c, 'B', 403), false);
    assert.equal($c.leerCampo('ENV', 'calle'), 'a mano');
    assert.equal(D.leer().Envio.Calle, 'a mano');
});
