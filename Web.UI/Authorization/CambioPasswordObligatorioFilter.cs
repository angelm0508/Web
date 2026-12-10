using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Mvc.Filters;
using Web.ApiClient.Autenticacion;

namespace Web.UI.Authorization
{
    /// <summary>
    /// Filtro global: con CambiarPassword=S en la sesión solo quedan las acciones con
    /// <see cref="PermiteCambioPasswordAttribute"/>. Las pantallas redirigen a Cuenta/CambiarContrasena y las
    /// peticiones de los scripts reciben 403 con el mismo mensaje que la API.
    /// </summary>
    public class CambioPasswordObligatorioFilter : IAuthorizationFilter
    {
        public const string Mensaje = "Debe cambiar su contraseña antes de continuar.";

        public void OnAuthorization(AuthorizationFilterContext context)
        {
            var user = context.HttpContext.User;
            if (user?.Identity?.IsAuthenticated != true)
                return;
            if (user.FindFirst(AuthConstants.ClaimCambiarPassword)?.Value != "S")
                return;
            if (context.ActionDescriptor.EndpointMetadata.OfType<PermiteCambioPasswordAttribute>().Any())
                return;

            var request = context.HttpContext.Request;
            var esScript = request.Headers["X-Requested-With"] == "XMLHttpRequest"
                || request.Headers.ContainsKey("X-CSRF-TOKEN")
                || request.Headers.Accept.Any(a => a != null && a.Contains("application/json"));
            if (esScript)
            {
                context.Result = new JsonResult(new { resultado = false, mensaje = Mensaje })
                {
                    StatusCode = StatusCodes.Status403Forbidden
                };
                return;
            }

            var returnUrl = HttpMethods.IsGet(request.Method)
                ? request.PathBase + request.Path + request.QueryString
                : null;
            context.Result = new RedirectToActionResult("CambiarContrasena", "Cuenta", new { returnUrl });
        }
    }
}
