using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Web.ApiClient.Clientes;

namespace Web.UI.Controllers
{
    [Authorize]
    public class LotesController : Controller
    {
        private readonly ILoteApiClient _lotes;

        public LotesController(ILoteApiClient lotes) => _lotes = lotes;

        // Los usa la ventana de lotes de Entrada/Salida/Transferencia: basta con estar autenticado, igual que en la API.
        [HttpGet]
        public async Task<IActionResult> Disponibles(string articulo, string almacen, DateTime? fecha) =>
            Json(await _lotes.DisponiblesAsync(articulo, almacen, fecha));

        [HttpGet]
        public async Task<IActionResult> Propuesta(string articulo, string almacen, decimal cantidad, DateTime? fecha) =>
            Json(await _lotes.PropuestaAsync(articulo, almacen, cantidad, fecha));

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
