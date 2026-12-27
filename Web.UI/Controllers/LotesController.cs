using System.Globalization;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Web.ApiClient.Clientes;
using Web.ApiClient.Dtos.Lote;
using Web.UI.Authorization;

namespace Web.UI.Controllers
{
    [Authorize]
    public class LotesController : Controller
    {
        private const string Modulo = "Lotes";

        private readonly ILoteApiClient _lotes;

        public LotesController(ILoteApiClient lotes) => _lotes = lotes;

        [RequierePermiso(Modulo, Accion.Ver)]
        public IActionResult Index(string? vencimiento)
        {
            // Filtro inicial que llega desde el inicio: solo «vencidos» o un número de días válido.
            ViewBag.Vencimiento = vencimiento == "vencidos"
                ? vencimiento
                : int.TryParse(vencimiento, NumberStyles.None, CultureInfo.InvariantCulture, out var dias) && dias <= 3650
                    ? dias.ToString(CultureInfo.InvariantCulture)
                    : null;
            return View();
        }

        [HttpGet]
        [RequierePermiso(Modulo, Accion.Ver)]
        public async Task<IActionResult> ObtenerTodos(string? articulo, string? estado, int? vencenEnDias, bool vencidos = false, bool conExistencia = true) =>
            Json(await _lotes.ListarAsync(articulo, estado, vencenEnDias, vencidos, conExistencia));

        // El número de lote puede llevar «/»: por eso viaja en la cadena de consulta y no en la ruta.
        [HttpGet]
        [RequierePermiso(Modulo, Accion.Ver)]
        public async Task<IActionResult> FormularioEditar(string articulo, string lote)
        {
            var respuesta = await _lotes.ObtenerAsync(articulo, lote);
            if (!respuesta.Resultado || respuesta.Dato is null)
                return NotFound();
            return PartialView("_Form", respuesta.Dato);
        }

        [HttpPost]
        [ValidateAntiForgeryToken]
        [RequierePermiso(Modulo, Accion.Actualizar)]
        public async Task<IActionResult> Editar(string articulo, string lote, [FromBody] LoteActualizarDTO dto) =>
            Json(await _lotes.ActualizarAsync(articulo, lote, dto));

        // Los usa la ventana de lotes de Entrada/Salida/Transferencia, compras y ventas: basta con estar autenticado, igual que en la API.
        [HttpGet]
        public async Task<IActionResult> Disponibles(string articulo, string almacen, DateTime? fecha) =>
            Json(await _lotes.DisponiblesAsync(articulo, almacen, fecha));

        [HttpGet]
        public async Task<IActionResult> Propuesta(string articulo, string almacen, decimal cantidad, DateTime? fecha,
            bool devolucion = false, int? facturaCompraBase = null, bool devolucionCliente = false, int? facturaBase = null) =>
            Json(devolucionCliente
                ? await _lotes.PropuestaDevolucionClienteAsync(articulo, almacen, cantidad, facturaBase)
                : devolucion
                ? await _lotes.PropuestaDevolucionAsync(articulo, almacen, cantidad, fecha, facturaCompraBase)
                : await _lotes.PropuestaAsync(articulo, almacen, cantidad, fecha));

        // Lotes ya registrados del artículo, para sugerirlos en una entrada. La lista completa pide Lotes.Ver en la API:
        // sin ese permiso se sugieren solo los que tienen existencia en el almacén de la línea.
        [HttpGet]
        public async Task<IActionResult> Existentes(string articulo, string? almacen, DateTime? fecha)
        {
            if (string.IsNullOrWhiteSpace(articulo))
                return Json(new { resultado = false, mensaje = "Indica el artículo." });

            var todos = await _lotes.ListarAsync(articulo, null, null, false, false);
            return todos.Resultado
                ? Json(todos)
                : Json(await _lotes.DisponiblesAsync(articulo, almacen ?? "", fecha));
        }
    }
}
