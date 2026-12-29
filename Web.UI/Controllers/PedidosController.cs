using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Mvc.Rendering;
using System.Linq;
using Web.ApiClient.Clientes;
using Web.ApiClient.Dtos.DocumentoBase;
using Web.ApiClient.Dtos.Pedido;
using Web.ApiClient.Dtos.PedidoDetalle;
using Web.UI.Authorization;

namespace Web.UI.Controllers
{
    [Authorize]
    public class PedidosController : Controller
    {
        private readonly IPedidoApiClient _pedidos;
        private readonly IPedidoDetalleApiClient _detalles;
        private readonly ISocioNegocioApiClient _socios;
        private readonly IMonedaApiClient _monedas;
        private readonly IArticuloApiClient _articulos;
        private readonly IAlmacenApiClient _almacenes;
        private readonly IImpuestoApiClient _impuestos;
        private readonly INumeracionDocumentoDetApiClient _series;
        private readonly INumeracionDocumentoApiClient _numeracion;
        private readonly IDocumentoBaseApiClient _documentoBase;

        // Tipo de objeto de Pedido (destino de "Copiar a").
        private const int TipoDestinoPedido = 4;

        // CodigoObj de NumeracionDocumento que identifica a "Pedidos" como tipo de objeto.
        private const string CodigoObjPedido = "4";
        private const string SubTipoDocPedido = "--";

        public PedidosController(
            IPedidoApiClient pedidos,
            IPedidoDetalleApiClient detalles,
            ISocioNegocioApiClient socios,
            IMonedaApiClient monedas,
            IArticuloApiClient articulos,
            IAlmacenApiClient almacenes,
            IImpuestoApiClient impuestos,
            INumeracionDocumentoDetApiClient series,
            INumeracionDocumentoApiClient numeracion,
            IDocumentoBaseApiClient documentoBase)
        {
            _pedidos = pedidos;
            _detalles = detalles;
            _socios = socios;
            _monedas = monedas;
            _articulos = articulos;
            _almacenes = almacenes;
            _impuestos = impuestos;
            _series = series;
            _numeracion = numeracion;
            _documentoBase = documentoBase;
        }

        [RequierePermiso("Pedidos", Accion.Ver)]
        public IActionResult Index() => View();

        [HttpGet]
        [RequierePermiso("Pedidos", Accion.Ver)]
        public async Task<IActionResult> ObtenerTodos()
        {
            var respuesta = await _pedidos.ObtenerTodoAsync();
            return Json(respuesta);
        }

        [HttpGet]
        [RequierePermiso("Pedidos", Accion.Agregar)]
        public async Task<IActionResult> FormularioCrear(int? baseTipo = null, int? baseEntry = null)
        {
            // "Copiar a": el borrador trae la cabecera y las líneas abiertas del documento origen.
            DocumentoBaseBorradorDTO? borrador = null;
            if (baseTipo.HasValue && baseEntry.HasValue)
            {
                var copia = await _documentoBase.ObtenerBorradorAsync(baseTipo.Value, baseEntry.Value, TipoDestinoPedido);
                if (!copia.Resultado || copia.Dato is null)
                    return BadRequest(copia.Mensaje);   // el JS lo muestra con App.mostrarError
                borrador = copia.Dato;
            }
            ViewBag.Borrador = borrador;

            await CargarDropdownsAsync();
            var series = await _series.ObtenerPorDocumentoAsync(CodigoObjPedido);
            ViewBag.SeriesPedido = (series.Dato ?? []).Where(s => s.SubTipoDoc == SubTipoDocPedido);

            // Serie preseleccionada: la que está configurada como "por defecto" para este objeto en
            // la pantalla "Numeración de documentos" (NumeracionDocumento.SerieDfct).
            var numeraciones = await _numeracion.ObtenerTodoAsync();
            var numeracionActual = (numeraciones.Dato ?? []).FirstOrDefault(n => n.CodigoObj == CodigoObjPedido && n.SubTipoDoc == SubTipoDocPedido);
            ViewBag.SerieDefecto = numeracionActual?.SerieDfct;

            ViewBag.EsEdicion = false;
            ViewBag.CreditoDatos = CreditoDocumento.Datos(User);   // permisos de crédito (consultar posición / autorizar exceso)
            var dto = new PedidoCrearDTO { EstadoDoc = "A", TipoObjeto = "4", FechaDoc = DateTime.Today, FechaEmision = DateTime.Today };
            if (borrador is not null)
            {
                dto.CodigoSn = borrador.Cabecera.CodigoSn;
                dto.NombreSn = borrador.Cabecera.NombreSn;
                dto.Direccion = borrador.Cabecera.Direccion;
                dto.Nit = borrador.Cabecera.Nit;
                dto.CodigoEmpleado = borrador.Cabecera.CodigoEmpleado;
                dto.CodSucursal = borrador.Cabecera.CodSucursal;
                dto.MonedaDoc = borrador.Cabecera.MonedaDoc;
                dto.PrctjeDesc = borrador.Cabecera.PrctjeDesc;
                dto.PrctjeImpuesto = borrador.Cabecera.PrctjeImpuesto;
                dto.Comentario = borrador.Cabecera.Comentario;
                dto.Direcciones = borrador.Cabecera.Direcciones;
                dto.FechaDoc = DateTime.Today;
                dto.FechaEmision = DateTime.Today;
            }
            return PartialView("_Form", dto);
        }

        [HttpGet]
        [RequierePermiso("Pedidos", Accion.Ver)]
        public async Task<IActionResult> FormularioEditar(int entry)
        {
            var respuesta = await _pedidos.ObtenerAsync(entry);
            if (!respuesta.Resultado || respuesta.Dato is null)
                return NotFound();

            await CargarDropdownsAsync();
            ViewBag.EsEdicion = true;
            ViewBag.EntryActual = entry;
            ViewBag.CreditoDatos = CreditoDocumento.Datos(User);   // reabrir o cambiar de cliente también pasa por el control de crédito

            var serieInfo = await _series.ObtenerAsync(respuesta.Dato.Serie);
            ViewBag.NombreSerieActual = serieInfo.Resultado ? serieInfo.Dato?.NombreSerie : null;

            var dto = new PedidoCrearDTO
            {
                NumDoc = respuesta.Dato.NumDoc,
                Serie = respuesta.Dato.Serie,
                Cancelado = respuesta.Dato.Cancelado,
                EstadoDoc = respuesta.Dato.EstadoDoc,
                TipoObjeto = respuesta.Dato.TipoObjeto,
                FechaDoc = respuesta.Dato.FechaDoc,
                FechaEmision = respuesta.Dato.FechaEmision,
                CodigoSn = respuesta.Dato.CodigoSn,
                NombreSn = respuesta.Dato.NombreSn,
                Direccion = respuesta.Dato.Direccion,
                Nit = respuesta.Dato.Nit,
                CodigoEmpleado = respuesta.Dato.CodigoEmpleado,
                NombreEmpleado = respuesta.Dato.NombreEmpleado,
                CodSucursal = respuesta.Dato.CodSucursal,
                NombreSucursal = respuesta.Dato.NombreSucursal,
                MonedaDoc = respuesta.Dato.MonedaDoc,
                PrctjeImpuesto = respuesta.Dato.PrctjeImpuesto,
                TotalImp = respuesta.Dato.TotalImp,
                PrctjeDesc = respuesta.Dato.PrctjeDesc,
                TotalDesc = respuesta.Dato.TotalDesc,
                TotalBruto = respuesta.Dato.TotalBruto,
                TotalDoc = respuesta.Dato.TotalDoc,
                Comentario = respuesta.Dato.Comentario,
                Direcciones = respuesta.Dato.Direcciones
            };

            return PartialView("_Form", dto);
        }

        [HttpPost]
        [ValidateAntiForgeryToken]
        [RequierePermiso("Pedidos", Accion.Agregar)]
        public async Task<IActionResult> Crear([FromBody] PedidoCrearDTO dto)
        {
            // Control de crédito: la autorización de exceso solo pasa si el usuario tiene el permiso. Un rechazo por
            // crédito (409) vuelve en "respuesta" con su detalle "credito" para el diálogo del JS.
            dto.AutorizarExcesoCredito = CreditoDocumento.Autoriza(User, dto.AutorizarExcesoCredito);

            var respuesta = await _pedidos.InsertarAsync(dto);
            if (!respuesta.Resultado)
                return Json(CreditoDocumento.Proteger(User, respuesta));

            var creado = await _pedidos.ObtenerAsync(respuesta.Dato);
            return Json(new { respuesta.Resultado, respuesta.Mensaje, dato = respuesta.Dato, numDoc = creado.Dato?.NumDoc });
        }

        [HttpPost]
        [ValidateAntiForgeryToken]
        [RequierePermiso("Pedidos", Accion.Actualizar)]
        public async Task<IActionResult> Editar(int entry, [FromBody] PedidoCrearDTO dto)
        {
            var actual = await _pedidos.ObtenerAsync(entry);
            if (!actual.Resultado || actual.Dato is null)
                return NotFound(actual);

            var actualizar = new PedidoActualizarDTO
            {
                NumDoc = actual.Dato.NumDoc,
                Serie = actual.Dato.Serie,
                EstadoDoc = dto.EstadoDoc,
                TipoObjeto = dto.TipoObjeto,
                FechaDoc = dto.FechaDoc,
                FechaEmision = dto.FechaEmision,
                CodigoSn = dto.CodigoSn,
                NombreSn = dto.NombreSn,
                Direccion = dto.Direccion,
                MonedaDoc = dto.MonedaDoc,
                PrctjeImpuesto = actual.Dato.PrctjeImpuesto, // el campo ya no se edita en el encabezado (spec §B); se preserva el valor persistido
                TotalImp = dto.TotalImp,
                PrctjeDesc = dto.PrctjeDesc,
                TotalDesc = dto.TotalDesc,
                TotalBruto = dto.TotalBruto,
                TotalDoc = dto.TotalDoc,
                Comentario = dto.Comentario,
                Direcciones = dto.Direcciones,
                // Reabrir o cambiar de cliente se controla igual que el alta; la bandera solo viaja al reintentar desde el diálogo
                // de autorización (con la bandera y sin el permiso la API responde 403 aun en una actualización normal).
                AutorizarExcesoCredito = CreditoDocumento.Autoriza(User, dto.AutorizarExcesoCredito)
            };

            var respuesta = await _pedidos.ActualizarAsync(entry, actualizar);
            return Json(CreditoDocumento.Proteger(User, respuesta));
        }

        [HttpPost]
        [ValidateAntiForgeryToken]
        [RequierePermiso("Pedidos", Accion.Eliminar)]
        public async Task<IActionResult> Eliminar(int entry)
        {
            var respuesta = await _pedidos.EliminarAsync(entry);
            return Json(respuesta);
        }

        [HttpGet]
        [RequierePermiso("Pedidos", Accion.Ver)]
        public async Task<IActionResult> ObtenerDetalle(int entry)
        {
            var respuesta = await _detalles.ObtenerPorPedidoAsync(entry);
            return Json(respuesta);
        }

        [HttpGet]
        [RequierePermiso("Pedidos", Accion.Ver)]
        public async Task<IActionResult> BuscarSocios(string texto)
        {
            var respuesta = string.IsNullOrEmpty(texto)
                ? await _socios.ObtenerTodoAsync("C")
                : await _socios.ObtenerContenganNombreAsync(texto, "C");
            return Json(respuesta);
        }

        [HttpGet]
        [RequierePermiso("Pedidos", Accion.Ver)]
        public async Task<IActionResult> BuscarArticulos(string texto)
        {
            var respuesta = string.IsNullOrEmpty(texto)
                ? await _articulos.ObtenerTodoAsync()
                : await _articulos.ObtenerContenganNombreAsync(texto);
            return Json(respuesta);
        }

        [HttpGet]
        [RequierePermiso("Pedidos", Accion.Ver)]
        public async Task<IActionResult> BuscarArticulosPorCodigo(string texto)
        {
            var respuesta = string.IsNullOrEmpty(texto)
                ? await _articulos.ObtenerTodoAsync()
                : await _articulos.ObtenerContenganCodigoAsync(texto);
            return Json(respuesta);
        }

        [HttpGet]
        [RequierePermiso("Pedidos", Accion.Ver)]
        public async Task<IActionResult> BuscarAlmacenes(string texto, string? sucursal)
        {
            var respuesta = string.IsNullOrEmpty(texto)
                ? await _almacenes.ObtenerTodoAsync()
                : await _almacenes.ObtenerContenganNombreAsync(texto);
            return Json(FiltroSucursal.Almacenes(respuesta, sucursal));
        }

        [HttpGet]
        [RequierePermiso("Pedidos", Accion.Ver)]
        public async Task<IActionResult> BuscarImpuestos(string texto)
        {
            var respuesta = string.IsNullOrEmpty(texto)
                ? await _impuestos.ObtenerTodoAsync()
                : await _impuestos.ObtenerContenganNombreAsync(texto);
            return Json(respuesta);
        }

        [HttpGet]
        [RequierePermiso("Pedidos", Accion.Ver)]
        public async Task<IActionResult> ObtenerAlmacenPorCodigo(string codigo)
        {
            var respuesta = await _almacenes.ObtenerAsync(codigo);
            return Json(respuesta);
        }

        [HttpGet]
        [RequierePermiso("Pedidos", Accion.Ver)]
        public async Task<IActionResult> ObtenerImpuestoPorCodigo(string codigo)
        {
            var respuesta = await _impuestos.ObtenerAsync(codigo);
            return Json(respuesta);
        }

        [HttpPost]
        [ValidateAntiForgeryToken]
        [RequierePermiso("Pedidos", Accion.Agregar)]
        public async Task<IActionResult> CrearLinea([FromBody] PedidoDetalleCrearDTO dto)
        {
            var respuesta = await _detalles.InsertarAsync(dto);
            return Json(respuesta);
        }

        [HttpPost]
        [ValidateAntiForgeryToken]
        [RequierePermiso("Pedidos", Accion.Actualizar)]
        public async Task<IActionResult> EditarLinea(int entry, int noLinea, [FromBody] PedidoDetalleActualizarDTO dto)
        {
            var respuesta = await _detalles.ActualizarAsync(entry, noLinea, dto);
            return Json(respuesta);
        }

        [HttpPost]
        [ValidateAntiForgeryToken]
        [RequierePermiso("Pedidos", Accion.Eliminar)]
        public async Task<IActionResult> EliminarLinea(int entry, int noLinea)
        {
            var respuesta = await _detalles.EliminarAsync(entry, noLinea);
            return Json(respuesta);
        }

        private async Task CargarDropdownsAsync()
        {
            // Socio de Negocio, Artículo, Almacén e Impuesto ya no se cargan aquí como lista
            // completa -- el buscador con autocompletado los consulta bajo demanda
            // (BuscarSocios/BuscarArticulos/BuscarAlmacenes/BuscarImpuestos). Moneda sigue siendo
            // un <select> normal.
            var monedas = await _monedas.ObtenerTodoAsync();
            ViewBag.Monedas = new SelectList(monedas.Dato ?? [], "Codigo", "Nombre");
        }
    }
}
