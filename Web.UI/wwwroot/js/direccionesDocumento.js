// Sección «Direcciones» (envío y facturación) de los documentos; la dibuja Views/Shared/_DireccionesDocumento.cshtml.
// No depende de ningún documento en particular: el formulario llama a iniciar al abrirse, a cambiarSocio al elegir
// socio y a leer al guardar.
//
// Regla de seguridad: enviar las dos direcciones vacías BORRA las guardadas. Por eso leer() devuelve null (no enviar
// «Direcciones») mientras la sección no haya cargado completa, si falló una petición o si es de solo lectura.
(function () {
    const CAMPOS = ['codigo', 'calle', 'bloque', 'codigoPostal', 'pais', 'departamento', 'municipio'];
    const TIPOS = ['ENV', 'FAC'];

    // --- Lógica sin DOM (probada en tests-js/direccionesDocumento.test.js) ---

    /** Los siete campos como texto ('' si no hay dato). */
    function normalizar(direccion) {
        const salida = {};
        CAMPOS.forEach(c => { salida[c] = String((direccion && direccion[c]) ?? ''); });
        return salida;
    }

    /** Valores de una pestaña → objeto para la API, o null si no tiene ningún dato (el nombre elegido solo no cuenta). */
    function aDireccion(valores) {
        const v = normalizar(valores);
        if (CAMPOS.every(c => c === 'codigo' || v[c].trim() === '')) return null;
        const salida = {};
        CAMPOS.forEach(c => { salida[c[0].toUpperCase() + c.slice(1)] = v[c].trim() === '' ? null : v[c]; });
        return salida;
    }

    function departamentosDe(departamentos, pais) {
        return pais ? departamentos.filter(d => d.pais === pais) : [];
    }

    function municipiosDe(municipios, pais, departamento) {
        return pais && departamento ? municipios.filter(m => m.pais === pais && m.departamento === departamento) : [];
    }

    /** Un código guardado que no está en la lista se conserva como opción: nunca se pierde en silencio. */
    function conActual(opciones, actual) {
        if (!actual || opciones.some(o => o.valor === actual)) return opciones;
        return opciones.concat({ valor: actual, texto: actual });
    }

    /** La API ya las entrega ordenadas: la primera de cada tipo es la de menor número de línea. */
    function primeraDe(direcciones, tipo) {
        return direcciones.find(d => d.tipo === tipo) || null;
    }

    function puedeLeer(estado) {
        return !!estado && !estado.soloLectura && estado.catalogos !== null && !estado.socioPendiente && !estado.socioFallo;
    }

    const Puro = { normalizar, aDireccion, departamentosDe, municipiosDe, conActual, primeraDe, puedeLeer };
    if (typeof module !== 'undefined' && module.exports) module.exports = Puro;
    if (typeof jQuery === 'undefined' || typeof App === 'undefined') return;

    // --- Pantalla ---

    const $ = jQuery;
    const ERROR_CARGA = 'No se pudieron cargar las direcciones.';
    let actual = null; // estado del formulario abierto

    const $panel = (estado, tipo) => estado.$contenedor.find(`[data-tipo="${tipo}"]`);
    const $campo = (estado, tipo, campo) => $panel(estado, tipo).find(`[data-campo="${campo}"]`);

    function valores(estado, tipo) {
        const salida = {};
        CAMPOS.forEach(c => { salida[c] = $campo(estado, tipo, c).val() || ''; });
        return salida;
    }

    function llenarSelect($select, opciones, valor) {
        $select.empty().append($('<option>').val('').text('-- Seleccione --'));
        conActual(opciones, valor).forEach(o => $select.append($('<option>').val(o.valor).text(o.texto)));
        $select.val(valor || '');
    }

    const comoOpciones = lista => lista.map(x => ({ valor: x.codigo, texto: x.nombre ?? x.codigo }));

    function llenarUbicacion(estado, tipo, pais, departamento, municipio) {
        const c = estado.catalogos || { paises: [], departamentos: [], municipios: [] };
        llenarSelect($campo(estado, tipo, 'pais'), comoOpciones(c.paises), pais);
        llenarSelect($campo(estado, tipo, 'departamento'), comoOpciones(departamentosDe(c.departamentos, pais)), departamento);
        llenarSelect($campo(estado, tipo, 'municipio'), comoOpciones(municipiosDe(c.municipios, pais, departamento)), municipio);
    }

    function llenarListaSocio(estado, tipo, codigo) {
        const opciones = estado.direcciones.filter(d => d.tipo === tipo).map(d => ({ valor: d.codigo, texto: d.codigo }));
        llenarSelect($campo(estado, tipo, 'codigo'), opciones, codigo);
    }

    function pintar(estado, tipo, direccion) {
        const v = normalizar(direccion);
        ['calle', 'bloque', 'codigoPostal'].forEach(c => $campo(estado, tipo, c).val(v[c]));
        llenarListaSocio(estado, tipo, v.codigo);
        llenarUbicacion(estado, tipo, v.pais, v.departamento, v.municipio);
    }

    function avisarError(estado) {
        if (document.contains(estado.$contenedor[0])) App.mostrarError(ERROR_CARGA);
    }

    function cargarCatalogos(estado) {
        const fallo = () => avisarError(estado);
        $.get('/DireccionesDocumento/Catalogos').then(r => {
            if (!r || !Array.isArray(r.paises) || !Array.isArray(r.departamentos) || !Array.isArray(r.municipios)) return fallo();
            estado.catalogos = r;
            // Se rellenan las listas conservando lo que haya en pantalla (guardado, precargado o elegido).
            TIPOS.forEach(tipo => {
                const v = valores(estado, tipo);
                llenarUbicacion(estado, tipo, v.pais, v.departamento, v.municipio);
            });
        }, fallo);
    }

    /**
     * Pide las direcciones del socio. Las respuestas tardías se descartan. Resuelve true solo si llegó la respuesta
     * vigente (y ya se aplicó). Con 403 (sin permiso para ver socios) no hay lista ni precarga y no se avisa.
     */
    function pedirDirecciones(estado, codigoSn, reemplazar) {
        const id = ++estado.peticion;
        estado.socioPendiente = true;
        estado.socioFallo = false;
        return new Promise(resolver => {
            const fallo = xhr => {
                if (id !== estado.peticion) return resolver(false);
                estado.socioPendiente = false;
                if (xhr && xhr.status === 403) {
                    estado.direcciones = [];
                    TIPOS.forEach(tipo => llenarListaSocio(estado, tipo, valores(estado, tipo).codigo));
                } else {
                    estado.socioFallo = true;
                    if (reemplazar) estado.socio = null; // volver a elegirlo reintenta
                    avisarError(estado);
                }
                resolver(false);
            };
            $.get('/DireccionesDocumento/DeSocio', { codigoSn }).then(r => {
                if (id !== estado.peticion) return resolver(false); // ya eligió otro socio
                if (!Array.isArray(r)) return fallo();
                estado.socioPendiente = false;
                estado.direcciones = r;
                TIPOS.forEach(tipo => {
                    if (reemplazar) pintar(estado, tipo, primeraDe(r, tipo));
                    else llenarListaSocio(estado, tipo, valores(estado, tipo).codigo);
                });
                resolver(true);
            }, fallo);
        });
    }

    function enlazarEventos(estado) {
        const $c = estado.$contenedor;
        $c.off('.direcciones');

        $c.on('change.direcciones', '[data-campo="codigo"]', function () {
            const tipo = $(this).closest('[data-tipo]').data('tipo');
            const codigo = this.value;
            const elegida = estado.direcciones.find(d => d.tipo === tipo && d.codigo === codigo);
            if (elegida) pintar(estado, tipo, elegida);
        });

        $c.on('change.direcciones', '[data-campo="pais"]', function () {
            const tipo = $(this).closest('[data-tipo]').data('tipo');
            llenarUbicacion(estado, tipo, this.value, '', '');
        });

        $c.on('change.direcciones', '[data-campo="departamento"]', function () {
            const tipo = $(this).closest('[data-tipo]').data('tipo');
            llenarUbicacion(estado, tipo, valores(estado, tipo).pais, this.value, '');
        });

        $c.on('click.direcciones', '[data-accion="copiar-direccion"]', function () {
            pintar(estado, 'ENV', { ...valores(estado, 'FAC'), codigo: '' });
        });
    }

    App.direccionesDocumento = {
        iniciar: function ($contenedor) {
            actual = null;
            if (!$contenedor || $contenedor.length === 0) return;

            const datosEl = $contenedor.find('script[type="application/json"]')[0];
            const guardadas = (datosEl && JSON.parse(datosEl.textContent)) || {};
            const estado = {
                $contenedor,
                soloLectura: String($contenedor.data('solo-lectura')) === 'true',
                socio: String($contenedor.attr('data-socio') || ''),
                direcciones: [],
                catalogos: null,
                peticion: 0,
                socioPendiente: false,
                socioFallo: false
            };
            actual = estado;

            // Lo guardado se pinta de inmediato; las peticiones que llegan después solo completan las listas.
            pintar(estado, 'ENV', guardadas.envio);
            pintar(estado, 'FAC', guardadas.facturacion);
            enlazarEventos(estado);
            cargarCatalogos(estado);
            if (estado.socio && !estado.soloLectura) pedirDirecciones(estado, estado.socio, false);
        },

        /**
         * Reemplaza las dos direcciones con la primera de cada tipo del socio (o las vacía sin socio).
         * Resuelve true si las reemplazó; el texto de dirección anterior deja entonces de valer.
         */
        cambiarSocio: function (codigoSn) {
            const estado = actual;
            const codigo = String(codigoSn ?? '');
            // Sin cambio de socio no se toca nada (el buscador avisa también al salir de un campo vacío).
            if (!estado || estado.soloLectura || codigo === estado.socio) return Promise.resolve(false);
            estado.socio = codigo;

            const reemplazada = () => estado.$contenedor.find('[data-direccion-registrada]').addClass('d-none');
            if (!codigo) {
                estado.peticion++;
                estado.socioPendiente = false;
                estado.socioFallo = false;
                estado.direcciones = [];
                TIPOS.forEach(tipo => pintar(estado, tipo, null));
                reemplazada();
                return Promise.resolve(true);
            }
            return pedirDirecciones(estado, codigo, true).then(ok => {
                if (ok) reemplazada();
                return ok;
            });
        },

        /** { Envio, Facturacion } para guardar, o null si no se debe enviar (ver la regla de seguridad de arriba). */
        leer: function () {
            if (!puedeLeer(actual) || !document.contains(actual.$contenedor[0])) return null;
            return { Envio: aDireccion(valores(actual, 'ENV')), Facturacion: aDireccion(valores(actual, 'FAC')) };
        }
    };
})();
