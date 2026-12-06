using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Web.ApiClient.Clientes;
using Web.ApiClient.Dtos;
using Web.ApiClient.Dtos.DocumentoEmpleado;

namespace Web.UI.Controllers
{
    /// <summary>
    /// Proxy JSON del cambio de empleado de un documento abierto (wwwroot/js/empleado-documento.js). No lleva
    /// [RequierePermiso] porque el módulo depende del tipo de documento: el permiso (Actualizar) y las reglas
    /// (documento abierto, empleado activo) los aplica la API y su respuesta se devuelve tal cual.
    /// </summary>
    [Authorize]
    public class DocumentoEmpleadoController : Controller
    {
        private readonly IDocumentoEmpleadoApiClient _documentoEmpleado;

        public DocumentoEmpleadoController(IDocumentoEmpleadoApiClient documentoEmpleado)
        {
            _documentoEmpleado = documentoEmpleado;
        }

        [HttpPut("DocumentoEmpleado/{tipo}/{entry:int}")]
        [ValidateAntiForgeryToken]
        public async Task<IActionResult> Asignar(string tipo, int entry, [FromBody] AsignarEmpleadoDTO dto)
        {
            if (dto is null)
                return Json(new Respuesta<bool> { Resultado = false, Mensaje = "Los datos del empleado son obligatorios." });

            var respuesta = await _documentoEmpleado.AsignarAsync(tipo, entry, new AsignarEmpleadoDTO { CodigoEmpleado = dto.CodigoEmpleado });
            return Json(respuesta);
        }
    }
}
