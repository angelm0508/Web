// Cableado de la sección «Direcciones» en los diez formularios de ventas y compras: cada script se carga con un jQuery
// simulado y se disparan sus propios manejadores (abrir, elegir socio, factura base y guardar).
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const tick = () => new Promise(r => setImmediate(r));
const pendiente = () => { let resolver; const promesa = new Promise(r => { resolver = r; }); return { promesa, resolver }; };

const factura = {
    entry: 7, numDoc: 12, codigoSn: 'C1', direccion: 'texto de la factura', disponible: 100, direcciones: { envio: { calle: 'x' } },
    lineas: [{ codArticulo: 'A1', codAlmacen: '01', descripcion: 'd', cantidad: 1, precio: 10, totalLinea: 10 }]
};

/** Carga wwwroot/js/<archivo> y devuelve los manejadores que registró y el registro de llamadas. */
function cargar(archivo) {
    const elementos = new Map();
    const manejadores = new Map();   // "evento selector" -> función
    const llamadas = [];
    const buscadores = {};
    const esperas = [];              // respuestas de ObtenerFacturaBase aún sin resolver
    const mundo = {
        preparado: { continuar: true, direcciones: { Envio: null, Facturacion: { Calle: 'x' } }, socioReemplazado: true },
        retenerFactura: false,
        borrador: null
    };

    function elemento(selector) {
        if (!elementos.has(selector)) elementos.set(selector, { valor: '', datos: {}, props: {}, clases: new Set() });
        return elementos.get(selector);
    }

    function envolver(el, selector) {
        const api = new Proxy({}, {
            get(_, nombre) {
                if (nombre === 'length') return el.ausente ? 0 : 1;
                if (nombre === 'then') return undefined;
                if (nombre === 'html' || nombre === 'text') return v => v === undefined ? '' : api;
                if (nombre === 'val') return v => v === undefined ? el.valor : (el.valor = v, api);
                if (nombre === 'data') return k => el.datos[k];
                if (nombre === 'prop') return (k, v) => v === undefined ? el.props[k] : (el.props[k] = v, api);
                if (nombre === 'hasClass') return c => el.clases.has(c);
                if (nombre === 'find' || nombre === 'filter') return () => envolver({ valor: '', datos: {}, props: {}, clases: new Set(), ausente: true });
                if (nombre === 'DataTable') return () => ({ ajax: { reload() {} } });
                if (nombre === 'on') return (eventos, filtro, fn) => {
                    const funcion = fn || filtro;
                    const clave = `${String(eventos).split('.')[0]} ${fn ? filtro : selector}`;
                    manejadores.set(clave, funcion);
                    return api;
                };
                return () => api;
            }
        });
        return api;
    }

    const $ = x => {
        if (typeof x === 'function') return x();
        if (typeof x === 'string') return envolver(elemento(x), x);
        return envolver(x && x.datos ? x : elemento('(otro)'), 'document');
    };
    $.get = (url, datos) => {
        if (url.endsWith('/ObtenerFacturaBase')) {
            const respuesta = { resultado: true, dato: factura };
            if (!mundo.retenerFactura) return Promise.resolve(respuesta);
            const espera = pendiente();
            esperas.push(() => espera.resolver(respuesta));
            return espera.promesa;
        }
        if (url.endsWith('/BuscarFacturasBase')) return Promise.resolve({ resultado: true, dato: [] });
        return Promise.resolve('<html>');
    };

    const App = {
        dataSrcTabla: null,
        datatableEsEs: {},
        sucursalDocumento: { actual: () => '' },
        direccionesDocumento: {
            iniciar: () => llamadas.push(['iniciar']),
            cambiarSocio: codigo => { llamadas.push(['cambiarSocio', codigo]); return Promise.resolve(false); },
            cargar: (d, texto) => llamadas.push(['cargar', d, texto]),
            ocultarTextoRegistrado: () => llamadas.push(['ocultarTexto']),
            prepararGuardado: async () => { llamadas.push(['preparar']); return mundo.preparado; }
        },
        autocompletar: o => { buscadores[o.endpoint] = o; return { establecer() {} }; },
        unidadesLinea: () => ({ limpiar() {}, leer: () => ({}) }),
        lotesDeLinea: () => new Proxy({}, { get: (_, n) => n === 'then' ? undefined : () => null }),
        recolectarFormulario: () => ({ CodigoSn: 'C1', Direccion: 'texto' }),
        enviarJson: async (url, metodo, datos) => { llamadas.push(['enviar', url, datos]); return { resultado: true, dato: 1 }; },
        sinCamposInternos: l => l,
        completarUnidadesLineas: async () => {},
        obtenerListaDeSocio: async () => null,
        leerBorrador: () => mundo.borrador,
        lineasDesdeBorrador: () => ({ lineas: [{ Cantidad: 1, CodAlmacen: '01', _id: 1 }], proximoId: 2 }),
        etiquetaOrigen: () => 'origen',
        celdaUnidadLinea: () => '',
        enlaceMaestroHtml: () => '',
        botonCopiarA: () => '',
        abrirCopiaSiCorresponde() {},
        abrirDocumentoSiCorresponde() {},
        mostrarError: m => llamadas.push(['error', m]),
        mostrarExito: async () => {},
        confirmarEliminar: async () => true
    };
    const nada = new Proxy({}, { get: (_, n) => n === 'then' ? undefined : () => null });

    const contexto = {
        $, App, console,
        jQuery: $,
        document: { getElementById: () => null },
        window: {},
        Swal: { fire: async () => ({ isConfirmed: true }) },
        bootstrap: {
            Modal: Object.assign(function () { return { show() {}, hide() {} }; },
                { getInstance: () => ({ hide() {} }), getOrCreateInstance: () => ({ show() {}, hide() {} }) })
        },
        CreditoDoc: {
            inicializar() {}, alElegirSocio() {}, avisarTotal() {}, valorLineasBase: () => 0,
            enviar: f => f(false)
        },
        CondicionPagoDoc: { inicializar() {}, preseleccionar() {}, validar: () => null, renderVence: () => '', actualizar() {} },
        FacturasPago: { ...nada, inicializar() {}, actualizarTotal() {}, validar: () => null, activo: () => false, pagoInmediato: () => 0 },
        setTimeout, clearTimeout
    };
    contexto.window = contexto;
    elemento('#modalFormulario').clases.add('show');
    vm.runInNewContext(fs.readFileSync(path.join(__dirname, '..', 'Web.UI', 'wwwroot', 'js', archivo), 'utf8'), contexto);

    const disparar = (clave, este) => {
        const fn = manejadores.get(clave);
        assert.ok(fn, `no hay manejador para ${clave}`);
        return fn.call(este || elemento(clave.split(' ')[1]), { preventDefault() {} });
    };
    return { elemento, disparar, llamadas, buscadores, esperas, mundo };
}

const FORMULARIOS = [
    { nombre: 'Pedidos', archivo: 'pedidos.js', doc: 'Pedido' },
    { nombre: 'Entregas', archivo: 'entregas.js', doc: 'Entrega' },
    { nombre: 'Facturas', archivo: 'facturas.js', doc: 'Factura' },
    { nombre: 'NotasCredito', archivo: 'notascredito.js', doc: 'NotaCredito', nota: true },
    { nombre: 'NotasDebito', archivo: 'notasdebito.js', doc: 'NotaDebito', nota: true },
    { nombre: 'PedidosCompra', archivo: 'pedidoscompra.js', doc: 'PedidoCompra', sinBorrador: true },
    { nombre: 'EntregasCompra', archivo: 'entregascompra.js', doc: 'EntregaCompra' },
    { nombre: 'FacturasCompra', archivo: 'facturascompra.js', doc: 'FacturaCompra' },
    { nombre: 'NotasCreditoCompra', archivo: 'notascreditocompra.js', doc: 'NotaCreditoCompra', nota: true },
    { nombre: 'NotasDebitoCompra', archivo: 'notasdebitocompra.js', doc: 'NotaDebitoCompra', nota: true }
];

/** Abre el formulario de alta y lo deja listo para guardar. */
async function abrirAlta(f) {
    const m = cargar(f.archivo);
    m.elemento(`#selectSerie${f.doc}`).valor = '1';
    m.elemento('#CodigoSn').valor = 'C1';
    m.elemento('#MonedaDoc').valor = 'GTQ';
    m.elemento('#DocType').valor = 'I';
    m.elemento(`#tblDetalle${f.doc}`).datos['es-edicion'] = false;
    m.mundo.borrador = f.nota || f.nombre === 'Pedidos' || f.sinBorrador ? null : {};
    await m.disparar('click #btnNuevo');
    await tick();
    if (f.nota) {
        m.elemento('#selectFacturaBase').valor = '7';
        await m.disparar('click #btnCargarFacturaBase');
    }
    return m;
}

const guardar = async (m, f, edicion) => {
    const boton = m.elemento(`#btnGuardar${f.doc}`);
    boton.datos = { edicion, entry: 5 };
    await m.disparar(`click #btnGuardar${f.doc}`, boton);
};
const enviados = m => m.llamadas.filter(l => l[0] === 'enviar');

for (const f of FORMULARIOS) {
    test(`${f.nombre}: inicia la sección al abrir y avisa el cambio de socio sin escribir el texto`, async () => {
        const m = await abrirAlta(f);
        assert.equal(m.llamadas.filter(l => l[0] === 'iniciar').length, 1);

        m.llamadas.length = 0;
        await m.buscadores[`/${f.nombre}/BuscarSocios`].onSeleccion({ codigo: 'C2', nombre: 'Dos' });
        assert.deepEqual(m.llamadas.filter(l => l[0] === 'cambiarSocio'), [['cambiarSocio', 'C2']]);
        await m.buscadores[`/${f.nombre}/BuscarSocios`].onSeleccion(null);
        assert.deepEqual(m.llamadas.filter(l => l[0] === 'cambiarSocio').at(-1), ['cambiarSocio', '']);
    });

    test(`${f.nombre}: al crear envía las direcciones y vacía el texto si se reemplazó el socio`, async () => {
        const m = await abrirAlta(f);
        await guardar(m, f, false);

        const [[, url, datos]] = enviados(m);
        assert.equal(url, `/${f.nombre}/Crear`);
        assert.deepEqual(datos.Direcciones, m.mundo.preparado.direcciones);
        assert.equal(datos.Direccion, '');
    });

    test(`${f.nombre}: sin direcciones que enviar no toca el texto`, async () => {
        const m = await abrirAlta(f);
        m.mundo.preparado = { continuar: true, direcciones: null, socioReemplazado: false };
        await guardar(m, f, false);

        const [[, , datos]] = enviados(m);
        assert.equal('Direcciones' in datos, false);
        assert.equal(datos.Direccion, 'texto');
    });

    test(`${f.nombre}: si las direcciones piden esperar no guarda y el botón vuelve a quedar activo`, async () => {
        const m = await abrirAlta(f);
        m.mundo.preparado = { continuar: false, direcciones: null, socioReemplazado: false };
        await guardar(m, f, false);

        assert.equal(enviados(m).length, 0);
        assert.equal(m.elemento(`#btnGuardar${f.doc}`).props.disabled, false);
    });
}

for (const f of FORMULARIOS.filter(x => x.nombre === 'Pedidos' || x.nombre === 'PedidosCompra')) {
    test(`${f.nombre}: al editar envía las direcciones`, async () => {
        const m = cargar(f.archivo);
        m.elemento(`#tblDetalle${f.doc}`).datos['es-edicion'] = true;
        await guardar(m, f, true);

        const [[, url, datos]] = enviados(m);
        assert.equal(url, `/${f.nombre}/Editar?entry=5`);
        assert.deepEqual(datos.Direcciones, m.mundo.preparado.direcciones);
    });
}

// En un documento nuevo, si algo no cargó, se guarda lo que se ve (data-nuevo).
for (const nombre of ['Cotizaciones', ...FORMULARIOS.map(f => f.nombre).filter(n => !n.includes('Compra'))]) {
    test(`${nombre}: la vista marca el documento nuevo`, () => {
        const vista = fs.readFileSync(path.join(__dirname, '..', 'Web.UI', 'Views', nombre, '_Form.cshtml'), 'utf8');
        assert.match(vista, /new DireccionesDocumentoVm\([^)]*Nuevo: !esEdicion\)/);
    });
}

test('la línea de la dirección registrada existe siempre en la sección', () => {
    const parcial = fs.readFileSync(path.join(__dirname, '..', 'Web.UI', 'Views', 'Shared', '_DireccionesDocumento.cshtml'), 'utf8');
    assert.equal(/@if[^\n]*\s*\{\s*<p[^>]*data-direccion-registrada/.test(parcial), false);
});

// El parcial decide el modo compra: sin estos dos datos «Envío» se llenaría con las direcciones del proveedor.
for (const f of FORMULARIOS.filter(x => x.nombre.includes('Compra'))) {
    test(`${f.nombre}: la vista pide la sección en modo compra y solo precarga la recepción al crear`, () => {
        const vista = fs.readFileSync(path.join(__dirname, '..', 'Web.UI', 'Views', f.nombre, '_Form.cshtml'), 'utf8');
        assert.match(vista, /new DireccionesDocumentoVm\([^)]*Compra: true, Nuevo: !esEdicion\)/);
        assert.match(vista, /<input type="hidden" asp-for="Direccion" \/>/);
    });
}

for (const f of FORMULARIOS.filter(x => x.nota)) {
    test(`${f.nombre}: la factura base aporta sus direcciones después de fijar el socio y deja su texto`, async () => {
        const m = await abrirAlta(f);
        const orden = m.llamadas.filter(l => l[0] === 'cambiarSocio' || l[0] === 'cargar');
        assert.deepEqual(orden, [['cambiarSocio', 'C1'], ['cargar', factura.direcciones, factura.direccion]]);
        assert.equal(m.elemento('#Direccion').valor, 'texto de la factura');
    });

    test(`${f.nombre}: al quitar la factura base se quita el texto que vino de ella`, async () => {
        const m = await abrirAlta(f);
        m.llamadas.length = 0;
        await m.disparar('click #btnQuitarFacturaBase');
        assert.equal(m.elemento('#Direccion').valor, '');
        assert.equal(m.llamadas.filter(l => l[0] === 'ocultarTexto').length, 1);
    });

    test(`${f.nombre}: al quitar la factura base no se borra un texto que no vino de ella`, async () => {
        const m = await abrirAlta(f);
        m.elemento('#Direccion').valor = 'otro';
        await m.disparar('click #btnQuitarFacturaBase');
        assert.equal(m.elemento('#Direccion').valor, 'otro');
    });

    const descartes = {
        'otra selección': m => { m.elemento('#selectFacturaBase').valor = '8'; return m.disparar('change #selectFacturaBase'); },
        'otro socio': m => m.buscadores[`/${f.nombre}/BuscarSocios`].onSeleccion({ codigo: 'C2' }),
        'otro formulario': m => m.disparar('click #btnNuevo'),
        'el formulario cerrado': m => { m.elemento('#modalFormulario').clases.delete('show'); }
    };
    for (const [caso, hacer] of Object.entries(descartes)) {
        test(`${f.nombre}: la factura base que llega tarde se descarta (${caso})`, async () => {
            const m = await abrirAlta(f);
            m.mundo.retenerFactura = true;
            m.llamadas.length = 0;
            m.elemento('#baseEntry').valor = '';
            const carga = m.disparar('click #btnCargarFacturaBase');
            await tick();
            await hacer(m);
            m.esperas.forEach(resolver => resolver());
            await carga;

            assert.equal(m.llamadas.filter(l => l[0] === 'cargar').length, 0);
            assert.equal(m.elemento('#baseEntry').valor, '');
        });
    }
}
