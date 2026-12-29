const test = require('node:test');
const assert = require('node:assert/strict');
const D = require('../Web.UI/wwwroot/js/direccionesDocumento.js');

test('una pestana sin datos es null aunque tenga un nombre elegido', () => {
    assert.equal(D.aDireccion({ codigo: 'CASA', calle: '  ' }), null);
    assert.equal(D.aDireccion(null), null);
});

test('una pestana con datos conserva el codigo y manda null en lo vacio', () => {
    assert.deepEqual(D.aDireccion({ codigo: 'CASA', calle: '1a calle', municipio: '01' }), {
        Codigo: 'CASA', Calle: '1a calle', Bloque: null, CodigoPostal: null, Pais: null, Departamento: null, Municipio: '01'
    });
});

test('departamento filtra por pais y municipio por pais y departamento', () => {
    const departamentos = [{ codigo: '1', pais: 'GT' }, { codigo: '2', pais: 'SV' }];
    const municipios = [{ codigo: 'a', pais: 'GT', departamento: '1' }, { codigo: 'b', pais: 'SV', departamento: '1' }];
    assert.deepEqual(D.departamentosDe(departamentos, 'GT').map(d => d.codigo), ['1']);
    assert.deepEqual(D.departamentosDe(departamentos, ''), []);
    assert.deepEqual(D.municipiosDe(municipios, 'GT', '1').map(m => m.codigo), ['a']);
    assert.deepEqual(D.municipiosDe(municipios, 'GT', ''), []);
});

test('un codigo guardado que no esta en la lista se conserva como opcion', () => {
    const opciones = [{ valor: 'A', texto: 'Alfa' }];
    assert.deepEqual(D.conActual(opciones, 'Z'), [...opciones, { valor: 'Z', texto: 'Z' }]);
    assert.equal(D.conActual(opciones, 'A'), opciones);
    assert.equal(D.conActual(opciones, ''), opciones);
});

test('la precarga toma la primera de cada tipo', () => {
    const lista = [{ tipo: 'ENV', codigo: 'E1' }, { tipo: 'FAC', codigo: 'F1' }, { tipo: 'FAC', codigo: 'F2' }];
    assert.equal(D.primeraDe(lista, 'FAC').codigo, 'F1');
    assert.equal(D.primeraDe([], 'ENV'), null);
});

test('dice por que no se pueden leer las direcciones', () => {
    const listo = { soloLectura: false, catalogos: {}, catalogosPendiente: false, socioPendiente: false, socioFallo: false };
    assert.equal(D.motivoSinLectura(listo), null);
    assert.equal(D.motivoSinLectura(null), 'sin-seccion');
    assert.equal(D.motivoSinLectura({ ...listo, soloLectura: true }), 'solo-lectura');
    assert.equal(D.motivoSinLectura({ ...listo, socioPendiente: true }), 'pendiente');
    assert.equal(D.motivoSinLectura({ ...listo, catalogos: null, catalogosPendiente: true }), 'pendiente');
    assert.equal(D.motivoSinLectura({ ...listo, socioFallo: true }), 'fallo');
    assert.equal(D.motivoSinLectura({ ...listo, catalogos: null }), 'fallo');
});
