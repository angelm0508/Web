using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Web.ApiClient.Clientes;
using Web.UI.Authorization;
using Web.UI.Models;

namespace Web.UI.Controllers
{
    /// <summary>
    /// Datos para las direcciones de envío y facturación de los documentos. Sin permiso de módulo propio:
    /// la API aplica los suyos. Un fallo responde con error (no con listas vacías): el formulario no debe
    /// confundirlo con «el socio no tiene direcciones», porque guardar dos direcciones vacías borra las guardadas.
    /// </summary>
    [Authorize]
    public class DireccionesDocumentoController : Controller
    {
        private readonly IDireccionDocumentoApiClient _direcciones;
        private readonly IPaisApiClient _paises;
        private readonly IDepartamentoApiClient _departamentos;
        private readonly IMunicipioApiClient _municipios;

        public DireccionesDocumentoController(
            IDireccionDocumentoApiClient direcciones,
            IPaisApiClient paises,
            IDepartamentoApiClient departamentos,
            IMunicipioApiClient municipios)
        {
            _direcciones = direcciones;
            _paises = paises;
            _departamentos = departamentos;
            _municipios = municipios;
        }

        [HttpGet]
        public async Task<IActionResult> Catalogos()
        {
            var paises = await _paises.ObtenerTodoAsync();
            var departamentos = await _departamentos.ObtenerTodoAsync();
            var municipios = await _municipios.ObtenerTodoAsync();
            if (!paises.Resultado || !departamentos.Resultado || !municipios.Resultado)
                return StatusCode(StatusCodes.Status502BadGateway);

            return Json(new
            {
                paises = paises.Dato ?? [],
                departamentos = departamentos.Dato ?? [],
                municipios = municipios.Dato ?? []
            });
        }

        [HttpGet]
        public async Task<IActionResult> DeSocio(string codigoSn)
        {
            if (string.IsNullOrWhiteSpace(codigoSn))
                return Json(Array.Empty<DireccionDeSocio>());

            // Sin permiso para ver socios no hay lista ni precarga (y el formulario no avisa de error).
            if (!User.TienePermiso("SociosNegocio", Accion.Ver))
                return StatusCode(StatusCodes.Status403Forbidden);

            var direcciones = await _direcciones.DeSocioAsync(codigoSn);
            if (!direcciones.Resultado)
                return StatusCode(StatusCodes.Status502BadGateway);

            return Json(DireccionesDocumentoDatos.DeSocio(direcciones.Dato ?? [], codigoSn));
        }

        /// <summary>Direccion de recepcion propia (compras): la de la sucursal o la de la empresa; `null` si no hay.</summary>
        [HttpGet]
        public async Task<IActionResult> Recepcion(string? codSucursal)
        {
            var recepcion = await _direcciones.RecepcionAsync(codSucursal);
            if (!recepcion.Resultado)
                return StatusCode(StatusCodes.Status502BadGateway);

            return Json(recepcion.Dato);
        }
    }
}
