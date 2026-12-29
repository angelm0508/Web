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
        removeClass() { el.clases = ''; return api; },
        closest() { return envolver({ tipo: el.tipo }); }
    };
    return api;
}

function contenedor(guardadas, socio, extra = {}) {
    const paneles = {};
    for (const tipo of ['ENV', 'FAC']) {
        const campos = {};
        for (const n of ['codigo', 'calle', 'bloque', 'codigoPostal', 'pais', 'departamento', 'municipio']) campos[n] = campo(tipo, n);
        paneles[tipo] = campos;
    }
    const el = { datos: { 'solo-lectura': false }, atributos: { 'data-socio': socio, ...extra } };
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

// Eventos delegados en document (la sucursal del documento) y sucursal elegida.
let delegados = [];
let sucursal = '';
const documentoJq = {
    off(nombre) { delegados = delegados.filter(d => d.nombre !== nombre); return documentoJq; },
    on(nombre, fn) { delegados.push({ nombre, fn }); return documentoJq; }
};
function cambiarSucursal(codigo) {
    sucursal = codigo;
    delegados.filter(d => d.nombre.startsWith('sucursal-documento:cambio')).forEach(d => d.fn({}, { codigo }));
}
global.App = { mostrarError: m => errores.push(m), sucursalDocumento: { actual: () => sucursal } };
global.Swal = { fire: async o => { avisos.push(o.text); return { isConfirmed: confirmar }; } };
global.jQuery = x => x === global.document ? documentoJq : typeof x === 'string' ? envolver({ valor: '' }) : envolver(x);
global.jQuery.get = (url, datos) => {
    let resolver, rechazar;
    const promesa = new Promise((a, b) => { resolver = a; rechazar = b; });
    peticiones.push({ url, datos, resolver, rechazar });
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

// --- Direcciones elegidas por el documento (cargar) ---

const delDocumento = { envio: { calle: 'doc envio' }, facturacion: { codigo: 'DF', calle: 'doc fac' } };

test('cargar pinta las dos, oculta el texto registrado y se envian', async () => {
    const $c = await abrir();
    D.cargar(delDocumento);
    assert.equal($c.leerCampo('ENV', 'calle'), 'doc envio');
    assert.equal($c.leerCampo('FAC', 'codigo'), 'DF');
    assert.equal($c.registrada.clases, 'd-none');
    assert.equal(D.leer().Facturacion.Calle, 'doc fac');
});

test('cargar(null) deja las dos vacias y conserva el texto del formulario', async () => {
    const $c = await abrir();
    const p = D.cambiarSocio('B');
    tomar('DeSocio').resolver(deSocio('B'));
    await p;
    D.cargar(null);
    for (const tipo of ['ENV', 'FAC']) assert.equal($c.leerCampo(tipo, 'calle'), '');
    assert.deepEqual(await D.prepararGuardado(),
        { continuar: true, direcciones: { Envio: null, Facturacion: null }, socioReemplazado: false });
});

test('una respuesta pendiente del socio no pisa lo cargado', async () => {
    const $c = await abrir('', null);
    const p = D.cambiarSocio('B');
    D.cargar(delDocumento);
    assert.equal(D.motivo(), null);
    tomar('DeSocio').resolver(deSocio('B'));
    assert.equal(await p, false);
    assert.equal($c.leerCampo('ENV', 'calle'), 'doc envio');
    assert.equal($c.leerCampo('FAC', 'calle'), 'doc fac');
});

test('si falla la peticion pendiente, lo cargado se envia sin preguntar', async () => {
    await abrir('', null);
    const p = D.cambiarSocio('B');
    D.cargar(delDocumento);
    tomar('DeSocio').rechazar({ status: 502 });
    await p;
    const r = await D.prepararGuardado();
    assert.equal(r.direcciones.Envio.Calle, 'doc envio');
    assert.equal(avisos.length, 0);
});

test('cambiar de socio despues de cargar vuelve a reemplazar', async () => {
    const $c = await abrir();
    D.cargar(delDocumento);
    const p = D.cambiarSocio('B');
    tomar('DeSocio').resolver(deSocio('B'));
    assert.equal(await p, true);
    assert.equal($c.leerCampo('ENV', 'calle'), 'B envio');
    assert.equal(D.leer().Facturacion.Calle, 'B fac');
});

// --- Compras ---

const recepcion = c => ({ codigo: null, calle: `recepcion ${c}` });

/** Formulario de compra con las cargas iniciales (catalogos y socio) resueltas; la recepcion queda pendiente. */
async function abrirCompra({ socio = 'A', datos = null, nuevo = true, suc = 'S1' } = {}) {
    peticiones = [];
    errores.length = 0;
    avisos.length = 0;
    confirmar = true;
    sucursal = suc;
    const $c = contenedor(datos, socio, { 'data-compra': 'true', 'data-nuevo': String(nuevo) });
    D.iniciar($c);
    tomar('Catalogos').resolver(catalogos);
    if (socio) tomar('DeSocio').resolver(deSocio(socio));
    await tick();
    return $c;
}

const sinRecepcion = () => assert.equal(peticiones.filter(p => p.url.includes('Recepcion')).length, 0);

async function responderRecepcion(peticion, valor) {
    peticion.resolver(valor);
    await tick();
}

test('compra: un documento nuevo precarga la recepcion de la sucursal en envio', async () => {
    const $c = await abrirCompra();
    const p = tomar('Recepcion');
    assert.deepEqual(p.datos, { codSucursal: 'S1' });
    await responderRecepcion(p, recepcion('S1'));
    assert.equal($c.leerCampo('ENV', 'calle'), 'recepcion S1');
    assert.equal($c.leerCampo('FAC', 'calle'), '');
    assert.equal(D.leer().Envio.Calle, 'recepcion S1');
});

test('compra: no precarga en un documento guardado ni con envio ya elegido', async () => {
    await abrirCompra({ nuevo: false });
    sinRecepcion();
    cambiarSucursal('S2');
    sinRecepcion();
    await abrirCompra({ datos: { envio: { calle: 'del origen' }, facturacion: null } });
    sinRecepcion();
    cambiarSucursal('S2');
    sinRecepcion();
});

test('ventas: no pide la recepcion', async () => {
    await abrir();
    cambiarSucursal('S2');
    sinRecepcion();
});

test('compra: sigue a la sucursal y descarta la respuesta tardia', async () => {
    const $c = await abrirCompra({ suc: '' });
    const vieja = tomar('Recepcion');
    cambiarSucursal('S2');
    const nueva = tomar('Recepcion');
    assert.deepEqual(nueva.datos, { codSucursal: 'S2' });
    await responderRecepcion(nueva, recepcion('S2'));
    await responderRecepcion(vieja, recepcion('vieja'));
    assert.equal($c.leerCampo('ENV', 'calle'), 'recepcion S2');
    cambiarSucursal('S2');
    sinRecepcion();
    cambiarSucursal('S3');
    await responderRecepcion(tomar('Recepcion'), null);
    assert.equal($c.leerCampo('ENV', 'calle'), '');
});

test('compra: si el usuario edita envio, ni la respuesta ni la sucursal lo pisan', async () => {
    const $c = await abrirCompra();
    const p = tomar('Recepcion');
    $c.escribir('ENV', 'calle', 'a mano');
    assert.equal(D.motivo(), null);
    await responderRecepcion(p, recepcion('S1'));
    assert.equal($c.leerCampo('ENV', 'calle'), 'a mano');
    const cambio = D.cambiarSocio('B');
    tomar('DeSocio').resolver(deSocio('B'));
    await cambio;
    cambiarSucursal('S2');
    sinRecepcion();
    assert.equal($c.leerCampo('ENV', 'calle'), 'a mano');
});

test('compra: con la recepcion pendiente, guardar pide esperar', async () => {
    await abrirCompra();
    assert.equal(D.motivo(), 'pendiente');
    assert.equal((await D.prepararGuardado()).continuar, false);
});

test('compra: un fallo de recepcion avisa, no borra ni bloquea el guardado y se puede repetir', async () => {
    const $c = await abrirCompra();
    await responderRecepcion(tomar('Recepcion'), recepcion('S1'));
    cambiarSucursal('S2');
    tomar('Recepcion').rechazar({ status: 502 });
    await tick();
    assert.equal(errores.length, 1);
    assert.equal($c.leerCampo('ENV', 'calle'), 'recepcion S1');
    const r = await D.prepararGuardado();
    assert.equal(r.continuar, true);
    assert.equal(r.direcciones.Envio.Calle, 'recepcion S1');
    assert.equal(avisos.length, 0);
    cambiarSucursal('S2');
    await responderRecepcion(tomar('Recepcion'), recepcion('S2'));
    assert.equal($c.leerCampo('ENV', 'calle'), 'recepcion S2');
});

test('compra: cambiar de proveedor reemplaza solo facturacion', async () => {
    const $c = await abrirCompra();
    await responderRecepcion(tomar('Recepcion'), recepcion('S1'));
    const p = D.cambiarSocio('B');
    assert.equal($c.leerCampo('FAC', 'calle'), '');
    assert.equal($c.leerCampo('ENV', 'calle'), 'recepcion S1');
    tomar('DeSocio').resolver(deSocio('B'));
    assert.equal(await p, true);
    assert.equal($c.leerCampo('FAC', 'calle'), 'B fac');
    assert.equal($c.leerCampo('ENV', 'calle'), 'recepcion S1');
    assert.deepEqual($c.paneles.ENV.codigo.opciones.map(o => o.valor), ['']);
});

test('compra: cargar con envio propio detiene la precarga de recepcion', async () => {
    const $c = await abrirCompra();
    const p = tomar('Recepcion');
    D.cargar(delDocumento);
    assert.equal(D.motivo(), null);
    await responderRecepcion(p, recepcion('S1'));
    cambiarSucursal('S2');
    sinRecepcion();
    assert.equal($c.leerCampo('ENV', 'calle'), 'doc envio');
});

const sinEnvio = { 'sin fila': null, 'solo con facturacion': { envio: null, facturacion: { calle: 'doc fac' } } };
for (const [caso, datos] of Object.entries(sinEnvio)) {
    test(`compra: una factura base sin envio (${caso}) conserva la recepcion y sigue a la sucursal`, async () => {
        const $c = await abrirCompra();
        await responderRecepcion(tomar('Recepcion'), recepcion('S1'));
        D.cargar(datos);
        assert.equal($c.leerCampo('ENV', 'calle'), 'recepcion S1');
        assert.equal($c.leerCampo('FAC', 'calle'), datos ? 'doc fac' : '');
        cambiarSucursal('S2');
        await responderRecepcion(tomar('Recepcion'), recepcion('S2'));
        assert.equal($c.leerCampo('ENV', 'calle'), 'recepcion S2');
    });
}

test('compra: con la recepcion pendiente, una factura base sin envio no la descarta', async () => {
    const $c = await abrirCompra();
    const p = tomar('Recepcion');
    D.cargar(null);
    assert.equal(D.motivo(), 'pendiente');
    await responderRecepcion(p, recepcion('S1'));
    assert.equal($c.leerCampo('ENV', 'calle'), 'recepcion S1');
});

test('compra: una factura base sin envio no toca lo que el usuario escribio', async () => {
    const $c = await abrirCompra();
    await responderRecepcion(tomar('Recepcion'), recepcion('S1'));
    $c.escribir('ENV', 'calle', 'a mano');
    D.cargar(null);
    assert.equal($c.leerCampo('ENV', 'calle'), 'a mano');
    cambiarSucursal('S2');
    sinRecepcion();
});

test('compra: tras una base con envio, otra sin envio vuelve a la recepcion propia', async () => {
    const $c = await abrirCompra();
    await responderRecepcion(tomar('Recepcion'), recepcion('S1'));
    D.cargar(delDocumento);
    D.cargar(null);
    assert.equal($c.leerCampo('ENV', 'calle'), '');
    await responderRecepcion(tomar('Recepcion'), recepcion('S1'));
    assert.equal($c.leerCampo('ENV', 'calle'), 'recepcion S1');
    cambiarSucursal('S2');
    await responderRecepcion(tomar('Recepcion'), recepcion('S2'));
    assert.equal($c.leerCampo('ENV', 'calle'), 'recepcion S2');
});

test('compra: lo editado sobre el envio de la factura base no se cambia por la recepcion', async () => {
    const $c = await abrirCompra();
    await responderRecepcion(tomar('Recepcion'), recepcion('S1'));
    D.cargar(delDocumento);
    $c.escribir('ENV', 'calle', 'a mano');
    D.cargar(null);
    sinRecepcion();
    assert.equal($c.leerCampo('ENV', 'calle'), 'a mano');
});

// --- Texto registrado de la factura base ---

test('cargar sin facturacion muestra el texto de la factura, y con ella lo oculta', async () => {
    const $c = await abrir('', null);
    D.cargar(null, 'texto viejo');
    assert.equal($c.registrada.clases, '');
    assert.equal($c.registrada.texto, 'Dirección registrada: texto viejo');
    D.cargar(delDocumento, 'texto viejo');
    assert.equal($c.registrada.clases, 'd-none');
    D.cargar({ envio: { calle: 'e' }, facturacion: null }, 'texto viejo');
    assert.equal($c.registrada.clases, '');
    D.cargar(null, '  ');
    assert.equal($c.registrada.clases, 'd-none');
    D.cargar(null, 'otro');
    D.ocultarTextoRegistrado();
    assert.equal($c.registrada.clases, 'd-none');
});

// --- Documento nuevo: si algo no cargo, se guarda lo que se ve ---

const DIALOGO_NUEVO = 'Las direcciones no se cargaron por completo. Se guardará lo que se ve en la pestaña «Direcciones». ' +
    '¿Guardar de todos modos?';

/** Documento nuevo cuya primera carga de catalogos y/o socio falla. */
async function abrirNuevo(socio, datos, fallan) {
    peticiones = [];
    errores.length = 0;
    avisos.length = 0;
    confirmar = true;
    const $c = contenedor(datos, socio, { 'data-nuevo': 'true' });
    D.iniciar($c);
    const catalogo = tomar('Catalogos');
    if (fallan.includes('Catalogos')) catalogo.rechazar({ status: 502 });
    else catalogo.resolver(catalogos);
    if (socio) {
        const delSocio = tomar('DeSocio');
        if (fallan.includes('DeSocio')) delSocio.rechazar({ status: 502 });
        else delSocio.resolver(deSocio(socio));
    }
    await tick();
    return $c;
}

test('nuevo: «Copiar a» con DeSocio fallando envia las del origen y conserva el texto', async () => {
    await abrirNuevo('A', guardadas, ['DeSocio']);
    const r = await guardarFallando();
    assert.equal(r.continuar, true);
    assert.equal(r.direcciones.Envio.Calle, 'guardada');
    assert.equal(r.direcciones.Facturacion, null);
    assert.equal(r.socioReemplazado, false);
    assert.equal(avisos.at(-1), DIALOGO_NUEVO);
});

test('nuevo: nota con factura base y Catalogos fallando envia las de la factura', async () => {
    await abrirNuevo('', null, ['Catalogos']);
    const p = D.cambiarSocio('B');
    tomar('DeSocio').resolver(deSocio('B'));
    await p;
    D.cargar(delDocumento);

    const guardado = D.prepararGuardado();
    tomar('Catalogos').rechazar({ status: 502 });
    const r = await guardado;
    assert.equal(r.direcciones.Envio.Calle, 'doc envio');
    assert.equal(r.direcciones.Facturacion.Calle, 'doc fac');
    assert.equal(r.socioReemplazado, false);
    assert.equal(avisos.at(-1), DIALOGO_NUEVO);
});

test('nuevo: con las dos secciones vacias no se vacia el texto heredado', async () => {
    await abrirNuevo('A', null, ['DeSocio']);
    assert.deepEqual(await guardarFallando(),
        { continuar: true, direcciones: { Envio: null, Facturacion: null }, socioReemplazado: false });
});

test('nuevo: tras cambiar de socio con fallo se vacia el texto del anterior', async () => {
    const $c = await abrirNuevo('A', null, []);
    await fallarCambio($c, 'B');
    const r = await guardarFallando();
    assert.equal(r.socioReemplazado, true);
    assert.equal(avisos.at(-1), DIALOGO_NUEVO);
});

test('nuevo: si cancela la confirmacion no se guarda', async () => {
    await abrirNuevo('A', guardadas, ['DeSocio']);
    confirmar = false;
    assert.equal((await guardarFallando()).continuar, false);
});

test('compra: tras cerrar el formulario no pide, ni pinta, ni avisa', async () => {
    const $c = await abrirCompra();
    const p = tomar('Recepcion');
    $c.cerrarModal();
    p.rechazar({ status: 502 });
    cambiarSucursal('S2');
    await tick();
    sinRecepcion();
    assert.equal(errores.length, 0);
});

test('compra: la suscripcion a la sucursal no se acumula entre formularios', async () => {
    await abrirCompra();
    await abrirCompra();
    assert.equal(delegados.length, 1);
    await abrir();
    assert.equal(delegados.length, 0);
});
