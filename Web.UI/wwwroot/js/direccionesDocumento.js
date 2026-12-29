// Sección «Direcciones» (envío y facturación) de los documentos; la dibuja Views/Shared/_DireccionesDocumento.cshtml.
// No depende de ningún documento en particular: el formulario llama a iniciar al abrirse, a cambiarSocio al elegir
// socio y a prepararGuardado al guardar.
//
// Regla de seguridad: enviar las dos direcciones vacías BORRA las guardadas. Por eso leer() devuelve null (no enviar
// «Direcciones») mientras la sección no haya cargado completa, si falló una petición o si es de solo lectura.
// prepararGuardado() evita que esa omisión sea silenciosa: hace esperar, reintenta o pide confirmación.
// Excepción: si se cambió de socio, las pestañas se vacían al instante y, si el usuario confirma tras el fallo, se envía
// lo que hay en pantalla: nunca se guarda el documento con las direcciones del socio anterior.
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

    /** Por qué no se pueden leer las direcciones, o null si se pueden. */
    function motivoSinLectura(estado) {
        if (!estado) return 'sin-seccion';
        if (estado.soloLectura) return 'solo-lectura';
        if (estado.socioPendiente || estado.catalogosPendiente) return 'pendiente';
        if (estado.socioFallo || estado.catalogos === null) return 'fallo';
        return null;
    }

    const Puro = { normalizar, aDireccion, departamentosDe, municipiosDe, conActual, primeraDe, motivoSinLectura };
    if (typeof module !== 'undefined' && module.exports) module.exports = Puro;
    if (typeof jQuery === 'undefined' || typeof App === 'undefined') return;

    // --- Pantalla ---

    const $ = jQuery;
    const ERROR_CARGA = 'No se pudieron cargar las direcciones.';
    const ESPERA = 'Las direcciones todavía se están cargando. Espera un momento y vuelve a guardar.';
    const CONFIRMAR = 'Las direcciones no se cargaron y no se guardarán. ¿Guardar de todos modos?';
    const CONFIRMAR_OTRO_SOCIO = 'Las direcciones no se cargaron por completo. Se quitarán las del socio anterior y lo ' +
        'que no se pudo cargar no se guardará. ¿Guardar de todos modos?';
    let actual = null; // estado del formulario abierto

    const $panel = (estado, tipo) => estado.$contenedor.find(`[data-tipo="${tipo}"]`);
    const $campo = (estado, tipo, campo) => $panel(estado, tipo).find(`[data-campo="${campo}"]`);

    function valores(estado, tipo) {
        const salida = {};
        CAMPOS.forEach(c => { salida[c] = $campo(estado, tipo, c).val() || ''; });
        return salida;
    }

    const enPantalla = estado =>
        ({ Envio: aDireccion(valores(estado, 'ENV')), Facturacion: aDireccion(valores(estado, 'FAC')) });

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

    /** El formulario sigue abierto (su modal no se ha cerrado) y es el último que se inició. */
    const vigente = estado => estado === actual && !estado.cerrado && document.contains(estado.$contenedor[0]);

    function avisarError(estado) {
        if (vigente(estado)) App.mostrarError(ERROR_CARGA);
    }

    function cargarCatalogos(estado) {
        estado.catalogosPendiente = true;
        return new Promise(resolver => {
            const fallo = () => {
                estado.catalogosPendiente = false;
                avisarError(estado);
                resolver(false);
            };
            $.get('/DireccionesDocumento/Catalogos').then(r => {
                if (!r || !Array.isArray(r.paises) || !Array.isArray(r.departamentos) || !Array.isArray(r.municipios)) return fallo();
                estado.catalogos = r;
                estado.catalogosPendiente = false;
                // Se rellenan las listas conservando lo que haya en pantalla (guardado, precargado o elegido).
                TIPOS.forEach(tipo => {
                    const v = valores(estado, tipo);
                    llenarUbicacion(estado, tipo, v.pais, v.departamento, v.municipio);
                });
                resolver(true);
            }, fallo);
        });
    }

    /** Las pestañas pasan a ser las del socio elegido; `direcciones` vacío las deja en blanco. */
    function reemplazar(estado, tipos) {
        tipos.forEach(tipo => pintar(estado, tipo, primeraDe(estado.direcciones, tipo)));
        estado.socioReemplazado = true;
        estado.$contenedor.find('[data-direccion-registrada]').addClass('d-none');
    }

    const soloListas = (estado, tipos) =>
        tipos.forEach(tipo => llenarListaSocio(estado, tipo, valores(estado, tipo).codigo));

    /**
     * Pide las direcciones del socio según estado.solicitud. Las respuestas tardías (otro socio u otro formulario) se
     * descartan. Resuelve true solo si reemplazó las pestañas. Al reintentar no se pisa una pestaña ya editada.
     * Con 403 (sin permiso para ver socios) no hay lista ni precarga y no se avisa (los datos de un socio anterior ya
     * se quitaron al cambiarlo).
     */
    function pedirDirecciones(estado, reintento) {
        const { codigo, cambio, habiaSocio } = estado.solicitud;
        const id = ++estado.peticion;
        estado.socioPendiente = true;
        estado.socioFallo = false;
        const tiposAReemplazar = () => TIPOS.filter(tipo => !(reintento && estado.editado[tipo]));
        return new Promise(resolver => {
            const descartada = () => id !== estado.peticion || estado !== actual;
            const fallo = xhr => {
                if (descartada()) return resolver(false);
                estado.socioPendiente = false;
                estado.direcciones = [];
                if (xhr && xhr.status === 403) {
                    soloListas(estado, TIPOS);
                    return resolver(cambio && habiaSocio);
                }
                estado.socioFallo = true;
                if (cambio) soloListas(estado, TIPOS); // la lista del socio anterior ya no vale
                avisarError(estado);
                resolver(false);
            };
            $.get('/DireccionesDocumento/DeSocio', { codigoSn: codigo }).then(r => {
                if (descartada()) return resolver(false);
                if (!Array.isArray(r)) return fallo();
                estado.socioPendiente = false;
                estado.direcciones = r;
                if (cambio) reemplazar(estado, tiposAReemplazar());
                soloListas(estado, TIPOS);
                resolver(cambio);
            }, fallo);
        });
    }

    function solicitar(estado, codigo, cambio, habiaSocio) {
        estado.solicitud = { codigo, cambio, habiaSocio };
        estado.editado = { ENV: false, FAC: false };
        return pedirDirecciones(estado, false);
    }

    /** Repite las peticiones que fallaron. */
    function reintentar(estado) {
        const pendientes = [];
        if (estado.catalogos === null) pendientes.push(cargarCatalogos(estado));
        if (estado.socioFallo) pendientes.push(pedirDirecciones(estado, true));
        return Promise.all(pendientes);
    }

    const avisarEspera = () => Swal.fire({ icon: 'info', title: 'Un momento', text: ESPERA });

    async function confirmarSinDirecciones(texto) {
        const resultado = await Swal.fire({
            icon: 'warning',
            title: 'Direcciones sin cargar',
            text: texto,
            showCancelButton: true,
            confirmButtonText: 'Guardar de todos modos',
            cancelButtonText: 'Cancelar'
        });
        return resultado.isConfirmed;
    }

    function enlazarEventos(estado) {
        const $c = estado.$contenedor;
        $c.off('.direcciones');

        $c.on('input.direcciones change.direcciones', '[data-campo]', function () {
            estado.editado[$(this).closest('[data-tipo]').data('tipo')] = true;
        });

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
            estado.editado.ENV = true;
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
                catalogosPendiente: false,
                peticion: 0,
                solicitud: null,
                editado: { ENV: false, FAC: false },
                socioPendiente: false,
                socioFallo: false,
                socioReemplazado: false,
                quitaAnterior: false, // se cambió un socio por otro: lo guardado del anterior ya no vale
                cerrado: false
            };
            actual = estado;
            // Al cerrar el modal el contenido sigue en la página: se marca para no guardar ni avisar después.
            $contenedor.closest('.modal').off('hide.bs.modal.direcciones')
                .on('hide.bs.modal.direcciones', e => { if (!e || e.target === e.currentTarget) estado.cerrado = true; });

            // Lo guardado se pinta de inmediato; las peticiones que llegan después solo completan las listas.
            pintar(estado, 'ENV', guardadas.envio);
            pintar(estado, 'FAC', guardadas.facturacion);
            enlazarEventos(estado);
            cargarCatalogos(estado);
            if (estado.socio && !estado.soloLectura) solicitar(estado, estado.socio, false, false);
        },

        /**
         * Reemplaza las dos direcciones con la primera de cada tipo del socio (o las vacía sin socio). Si había un
         * socio anterior, sus datos se quitan al instante, antes de pedir los del nuevo. Resuelve true si las reemplazó.
         */
        cambiarSocio: function (codigoSn) {
            const estado = actual;
            const codigo = String(codigoSn ?? '');
            if (!estado || estado.soloLectura) return Promise.resolve(false);
            // Sin cambio de socio no se toca nada (el buscador avisa también al salir de un campo vacío), salvo que
            // su carga hubiera fallado: elegirlo de nuevo la reintenta.
            if (codigo === estado.socio) return estado.socioFallo ? pedirDirecciones(estado, true) : Promise.resolve(false);
            const habiaSocio = estado.socio !== '';
            estado.socio = codigo;

            if (habiaSocio) {
                estado.quitaAnterior = true;
                estado.direcciones = [];
                reemplazar(estado, TIPOS);
            }
            if (!codigo) {
                estado.peticion++;
                estado.socioPendiente = false;
                estado.socioFallo = false;
                return Promise.resolve(true);
            }
            return solicitar(estado, codigo, true, habiaSocio);
        },

        /** { Envio, Facturacion } para guardar, o null si no se debe enviar (ver motivo()). */
        leer: function () {
            if (this.motivo() !== null) return null;
            return enPantalla(actual);
        },

        /** Por qué leer() devuelve null: 'sin-seccion', 'solo-lectura', 'pendiente', 'fallo' o null. */
        motivo: function () {
            return motivoSinLectura(actual && document.contains(actual.$contenedor[0]) ? actual : null);
        },

        /**
         * Para el botón Guardar. Resuelve { continuar, direcciones, socioReemplazado }:
         * - continuar false: no guardar (aún cargando, o el usuario canceló, o cerró el formulario);
         * - direcciones: lo que se envía, o null para no enviarlas (solo lectura, o fallo confirmado sin cambio de
         *   socio; con cambio de socio se envía lo que hay en pantalla);
         * - socioReemplazado: las direcciones que se envían sustituyen a las de otro socio, así que el texto de
         *   dirección que tenga el formulario ya no vale.
         */
        prepararGuardado: async function () {
            const estado = actual;
            const respuesta = (continuar, direcciones) =>
                ({ continuar, direcciones, socioReemplazado: !!direcciones && estado.socioReemplazado });

            let motivo = this.motivo();
            if (motivo === 'fallo') {
                await reintentar(estado);
                if (!vigente(estado)) return respuesta(false, null);
                motivo = this.motivo();
                if (motivo === 'fallo') {
                    const { quitaAnterior } = estado;
                    const confirmado = await confirmarSinDirecciones(quitaAnterior ? CONFIRMAR_OTRO_SOCIO : CONFIRMAR);
                    if (!confirmado || !vigente(estado)) return respuesta(false, null);
                    return respuesta(true, quitaAnterior ? enPantalla(estado) : null);
                }
            }
            if (motivo === 'pendiente') {
                await avisarEspera();
                return respuesta(false, null);
            }
            return respuesta(true, this.leer());
        }
    };
})();
