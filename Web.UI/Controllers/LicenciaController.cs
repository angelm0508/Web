using System.Text;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Web.ApiClient.Clientes;
using Web.ApiClient.Dtos;
using Web.ApiClient.Dtos.Licencia;
using Web.UI.Authorization;
using Web.UI.Models;
using Web.UI.Services;

namespace Web.UI.Controllers
{
    /// <summary>
    /// Pantalla «Licencia» (Administración). La puede abrir cualquier usuario con sesión: con la licencia vencida el filtro
    /// global lleva a todos aquí, y quien no tiene permiso ve el estado y el aviso de que lo comunique al administrador.
    /// </summary>
    [Authorize]
    public class LicenciaController : Controller
    {
        private const string Modulo = "Licencia";
        // Una licencia pesa menos de 1 KB; la API aplica el mismo tope.
        private const int MaximoBytesArchivo = 64 * 1024;

        private readonly ILicenciaApiClient _licencia;
        private readonly ILicenciaAviso _aviso;

        public LicenciaController(ILicenciaApiClient licencia, ILicenciaAviso aviso)
        {
            _licencia = licencia;
            _aviso = aviso;
        }

        public async Task<IActionResult> Index()
        {
            var puedeVer = User.TienePermiso(Modulo, Accion.Ver);
            var modelo = new LicenciaPantalla { PuedeVer = puedeVer };

            if (puedeVer)
            {
                var r = await _licencia.ObtenerDetalleAsync();
                if (r.Resultado && r.Dato is not null)
                    modelo.Detalle = r.Dato;
                else
                    modelo.Error = string.IsNullOrWhiteSpace(r.Mensaje) ? "La API no devolvió los datos de la licencia." : r.Mensaje;
            }
            else
            {
                var r = await _licencia.ObtenerAsync();
                if (r.Resultado && r.Dato is not null)
                    modelo.Estado = r.Dato;
                else
                    modelo.Error = string.IsNullOrWhiteSpace(r.Mensaje) ? "La API no devolvió el estado de la licencia." : r.Mensaje;
            }

            // Sin los datos cargados no hay formularios: solo se puede reintentar.
            modelo.PuedeEditar = puedeVer && modelo.Detalle is not null && User.TienePermiso(Modulo, Accion.Actualizar);
            return View(modelo);
        }

        [HttpPost]
        [ValidateAntiForgeryToken]
        [RequierePermiso(Modulo, Accion.Actualizar)]
        public async Task<IActionResult> GuardarClave([FromBody] LicenciaClaveGuardarDTO dto)
        {
            var clave = dto?.Clave?.Trim();
            if (string.IsNullOrEmpty(clave))
                return Json(new Respuesta<bool> { Resultado = false, Mensaje = "La clave de instalación es obligatoria." });

            return Json(Invalidando(await _licencia.GuardarClaveAsync(clave)));
        }

        [HttpPost]
        [ValidateAntiForgeryToken]
        [RequierePermiso(Modulo, Accion.Actualizar)]
        [RequestSizeLimit(2 * MaximoBytesArchivo)]
        public async Task<IActionResult> GuardarArchivo(IFormFile? archivo, [FromForm] string? texto)
        {
            if (string.IsNullOrWhiteSpace(texto) && archivo is { Length: > 0 })
            {
                if (archivo.Length > MaximoBytesArchivo)
                    return Json(new Respuesta<bool> { Resultado = false, Mensaje = "El archivo es demasiado grande para ser una licencia." });

                using var lector = new StreamReader(archivo.OpenReadStream(), Encoding.UTF8);
                texto = await lector.ReadToEndAsync();
            }

            if (string.IsNullOrWhiteSpace(texto))
                return Json(new Respuesta<bool> { Resultado = false, Mensaje = "Pega la licencia o selecciona un archivo .lic." });

            return Json(Invalidando(await _licencia.GuardarArchivoAsync(texto.Trim())));
        }

        [HttpPost]
        [ValidateAntiForgeryToken]
        [RequierePermiso(Modulo, Accion.Actualizar)]
        public async Task<IActionResult> Sincronizar() =>
            Json(Invalidando(await _licencia.SincronizarAsync()));

        // El estado cacheado del encabezado ya no vale tras guardar una clave o licencia o sincronizar con éxito.
        private Respuesta<bool> Invalidando(Respuesta<bool> respuesta)
        {
            if (respuesta.Resultado)
                _aviso.Invalidar();
            return respuesta;
        }
    }
}
