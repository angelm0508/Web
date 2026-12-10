using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.Net.Http.Headers;
using Web.UI.Authorization;
using Web.UI.Services;

namespace Web.UI.Controllers
{
    /// <summary>Logo público de la empresa (lo usan el login y el menú, también sin sesión). Sale de la caché de <see cref="IMarcaEmpresa"/>.</summary>
    [AllowAnonymous]
    [PermiteCambioPassword]
    public class MarcaController : Controller
    {
        private readonly IMarcaEmpresa _marca;

        public MarcaController(IMarcaEmpresa marca)
        {
            _marca = marca;
        }

        [HttpGet]
        public async Task<IActionResult> Logo()
        {
            var logo = await _marca.ObtenerLogoAsync();
            if (logo is null)
                return NotFound();

            var (contenido, contentType, eTag) = logo.Value;

            Response.Headers[HeaderNames.CacheControl] = "public, max-age=300";
            Response.Headers[HeaderNames.XContentTypeOptions] = "nosniff";

            if (!string.IsNullOrEmpty(eTag))
            {
                Response.Headers[HeaderNames.ETag] = eTag;

                // Validación condicional simple: si el navegador ya tiene esta versión, no se reenvían los bytes.
                var siNoCoincide = Request.Headers[HeaderNames.IfNoneMatch].ToString();
                if (!string.IsNullOrEmpty(siNoCoincide)
                    && siNoCoincide.Split(',').Any(v => string.Equals(v.Trim(), eTag, StringComparison.Ordinal) || v.Trim() == "*"))
                {
                    return StatusCode(StatusCodes.Status304NotModified);
                }
            }

            return File(contenido, contentType);
        }
    }
}
