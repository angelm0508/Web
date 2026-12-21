using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Web.ApiClient.Clientes;
using Web.ApiClient.Dtos.TransferenciaStock;
using Web.UI.Authorization;

namespace Web.UI.Controllers
{
    [Authorize]
    public class TransferenciasStockController : Controller
    {
        private const string Modulo = "TransferenciasStock";
        // CodigoObj de NumeracionDocumento de las transferencias de stock.
        private const string CodigoObj = "67";
        private const string SubTipoDoc = "--";

        private readonly ITransferenciaStockApiClient _transferencias;
        private readonly IArticuloApiClient _articulos;
        private readonly IAlmacenApiClient _almacenes;
        private readonly INumeracionDocumentoDetApiClient _series;
        private readonly INumeracionDocumentoApiClient _numeracion;

        public TransferenciasStockController(
            ITransferenciaStockApiClient transferencias, IArticuloApiClient articulos, IAlmacenApiClient almacenes,
            INumeracionDocumentoDetApiClient series, INumeracionDocumentoApiClient numeracion)
        {
            _transferencias = transferencias;
            _articulos = articulos;
            _almacenes = almacenes;
            _series = series;
            _numeracion = numeracion;
        }

        [RequierePermiso(Modulo, Accion.Ver)]
        public IActionResult Index() => View();

        [HttpGet]
        [RequierePermiso(Modulo, Accion.Ver)]
        public async Task<IActionResult> ObtenerTodos() => Json(await _transferencias.ObtenerTodoAsync());

        [HttpGet]
        [RequierePermiso(Modulo, Accion.Agregar)]
        public async Task<IActionResult> FormularioCrear()
        {
            var series = await _series.ObtenerPorDocumentoAsync(CodigoObj);
            ViewBag.Series = (series.Dato ?? []).Where(s => s.SubTipoDoc == SubTipoDoc);
            var numeraciones = await _numeracion.ObtenerTodoAsync();
            ViewBag.SerieDefecto = (numeraciones.Dato ?? [])
                .FirstOrDefault(n => n.CodigoObj == CodigoObj && n.SubTipoDoc == SubTipoDoc)?.SerieDfct;
            ViewBag.EsEdicion = false;
            return PartialView("_Form", new TransferenciaStockCrearDTO { FechaDoc = DateTime.Today, FechaContab = DateTime.Today });
        }

        [HttpGet]
        [RequierePermiso(Modulo, Accion.Ver)]
        public async Task<IActionResult> FormularioEditar(int entry)
        {
            var respuesta = await _transferencias.ObtenerAsync(entry);
            if (!respuesta.Resultado || respuesta.Dato is null)
                return NotFound();

            var d = respuesta.Dato;
            ViewBag.EsEdicion = true;
            ViewBag.EntryActual = entry;
            ViewBag.NombreSerie = d.NombreSerie;
            ViewBag.EtiquetaOrigen = $"{d.CodAlmacenOrigen} - {d.NombreAlmacenOrigen}";
            ViewBag.EtiquetaDestino = $"{d.CodAlmacenDestino} - {d.NombreAlmacenDestino}";
            ViewBag.NombreSucursal = d.NombreSucursal ?? d.CodSucursal;
            ViewBag.Cancelado = d.Cancelado;
            return PartialView("_Form", new TransferenciaStockCrearDTO
            {
                NumDoc = d.NumDoc, Serie = d.Serie, FechaDoc = d.FechaDoc, FechaContab = d.FechaContab,
                Referencia = d.Referencia, Comentario = d.Comentario,
                CodAlmacenOrigen = d.CodAlmacenOrigen, CodAlmacenDestino = d.CodAlmacenDestino
            });
        }

        [HttpPost]
        [ValidateAntiForgeryToken]
        [RequierePermiso(Modulo, Accion.Agregar)]
        public async Task<IActionResult> Crear([FromBody] TransferenciaStockCrearDTO dto)
        {
            var respuesta = await _transferencias.InsertarAsync(dto);
            if (!respuesta.Resultado)
                return Json(respuesta);

            var creado = await _transferencias.ObtenerAsync(respuesta.Dato);
            return Json(new { respuesta.Resultado, respuesta.Mensaje, dato = respuesta.Dato, numDoc = creado.Dato?.NumDoc });
        }

        [HttpPost]
        [ValidateAntiForgeryToken]
        [RequierePermiso(Modulo, Accion.Actualizar)]
        public async Task<IActionResult> Editar(int entry, [FromBody] TransferenciaStockActualizarDTO dto)
        {
            if (dto.Cancelado == "S" && !User.TienePermiso(Modulo, Accion.Eliminar))
                return Json(new { resultado = false, mensaje = "No tienes permiso para cancelar documentos." });
            return Json(await _transferencias.ActualizarAsync(entry, dto));
        }

        [HttpGet]
        [RequierePermiso(Modulo, Accion.Ver)]
        public async Task<IActionResult> ObtenerDetalle(int entry) => Json(await _transferencias.ObtenerLineasAsync(entry));

        [HttpGet]
        [RequierePermiso(Modulo, Accion.Ver)]
        public async Task<IActionResult> Disponible(string articulo, string almacen) =>
            Json(await _transferencias.DisponibleAsync(articulo, almacen));

        [HttpGet]
        [RequierePermiso(Modulo, Accion.Ver)]
        public async Task<IActionResult> BuscarArticulos(string texto) =>
            Json(string.IsNullOrEmpty(texto) ? await _articulos.ObtenerTodoAsync() : await _articulos.ObtenerContenganNombreAsync(texto));

        [HttpGet]
        [RequierePermiso(Modulo, Accion.Ver)]
        public async Task<IActionResult> BuscarArticulosPorCodigo(string texto) =>
            Json(string.IsNullOrEmpty(texto) ? await _articulos.ObtenerTodoAsync() : await _articulos.ObtenerContenganCodigoAsync(texto));

        // Sin filtro por sucursal: se puede trasladar entre almacenes de cualquiera.
        [HttpGet]
        [RequierePermiso(Modulo, Accion.Ver)]
        public async Task<IActionResult> BuscarAlmacenes(string texto) =>
            Json(string.IsNullOrEmpty(texto) ? await _almacenes.ObtenerTodoAsync() : await _almacenes.ObtenerContenganNombreAsync(texto));
    }
}
