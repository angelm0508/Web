using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Web.ApiClient.Clientes;

namespace Web.UI.Controllers
{
    /// <summary>
    /// Proxy JSON del pie de auditoría (wwwroot/js/auditoria.js). No lleva [RequierePermiso] porque el módulo depende
    /// del recurso: el permiso lo aplica la API y la respuesta se devuelve tal cual.
    /// </summary>
    [Authorize]
    public class AuditoriaController : Controller
    {
        private readonly IAuditoriaApiClient _auditoria;

        public AuditoriaController(IAuditoriaApiClient auditoria)
        {
            _auditoria = auditoria;
        }

        [HttpGet("Auditoria/{recurso}/{id}")]
        public async Task<IActionResult> Obtener(string recurso, string id)
        {
            var respuesta = await _auditoria.ObtenerAsync(recurso, id);
            return Json(respuesta);
        }
    }
}
