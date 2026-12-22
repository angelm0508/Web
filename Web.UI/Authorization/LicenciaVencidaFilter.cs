using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Mvc.Filters;
using Web.ApiClient.Autenticacion;
using Web.UI.Services;

namespace Web.UI.Authorization
{
    /// <summary>
    /// Filtro global: con la licencia vencida o inválida el usuario solo puede estar en la pantalla de Licencia (y en Cuenta, para
    /// entrar, salir o cambiar la contraseña; Marca sirve el logo del encabezado; Home/Error es la página de error). Las páginas redirigen; las peticiones de scripts siguen su curso y muestran el
    /// mensaje que devuelve la API.
    /// </summary>
    public class LicenciaVencidaFilter : IAsyncActionFilter
    {
        private static readonly string[] ControladoresExentos = { "Licencia", "Cuenta", "Marca" };
        private readonly ILicenciaAviso _aviso;

        public LicenciaVencidaFilter(ILicenciaAviso aviso) => _aviso = aviso;

        public async Task OnActionExecutionAsync(ActionExecutingContext contexto, ActionExecutionDelegate siguiente)
        {
            var http = contexto.HttpContext;
            var controlador = contexto.RouteData.Values["controller"]?.ToString();
            var accion = contexto.RouteData.Values["action"]?.ToString();
            if (http.User.Identity?.IsAuthenticated != true
                || ControladoresExentos.Contains(controlador, StringComparer.OrdinalIgnoreCase)
                || EsPaginaDeError(controlador, accion))
            {
                await siguiente();
                return;
            }

            var esScript = EsScript(http.Request);

            // 1) Una página nueva con la licencia ya vencida: ni se ejecuta la acción.
            if (HttpMethods.IsGet(http.Request.Method) && !esScript)
            {
                var estado = await _aviso.ObtenerAsync();
                if (estado is { Estado: "vencida" or "invalida" })
                {
                    contexto.Result = IrALicencia();
                    return;
                }
            }

            // 2) La licencia venció justo ahora (la caché aún no lo sabía): la API respondió 403 y la vista saldría con un error.
            var ejecutada = await siguiente();
            if (http.Items.ContainsKey(AuthConstants.ItemLicenciaVencida))
            {
                // La caché del aviso aún dice «vigente»: se descarta para que la siguiente petición lea el estado real.
                _aviso.Invalidar();
                if (!esScript && ejecutada.Result is ViewResult)
                    ejecutada.Result = IrALicencia();
            }
        }

        // Home/Error es la ruta de UseExceptionHandler: si un error no controlado redirigiera a Licencia y esa pantalla fallara,
        // habría un bucle de redirecciones.
        private static bool EsPaginaDeError(string? controlador, string? accion) =>
            string.Equals(controlador, "Home", StringComparison.OrdinalIgnoreCase)
            && string.Equals(accion, "Error", StringComparison.OrdinalIgnoreCase);

        private static RedirectToActionResult IrALicencia() => new("Index", "Licencia", null);

        private static bool EsScript(HttpRequest request) =>
            request.Headers["X-Requested-With"] == "XMLHttpRequest"
            || request.Headers.ContainsKey("X-CSRF-TOKEN")
            || request.Headers.Accept.Any(a => a != null && a.Contains("application/json"));
    }
}
