using System.Net;
using System.Net.Http.Headers;
using Microsoft.AspNetCore.Http;

namespace Web.ApiClient.Autenticacion
{
    /// <summary>
    /// Adjunta el JWT guardado en el claim de la cookie de sesión al header Authorization de cada petición saliente hacia
    /// la API y, si la API responde «licencia vencida» (403 con X-Licencia-Codigo), lo anota en HttpContext.Items para que
    /// el filtro de MVC lleve al usuario a la pantalla de Licencia.
    /// </summary>
    public class JwtAuthorizationHandler : DelegatingHandler
    {
        private readonly IHttpContextAccessor _httpContextAccessor;

        public JwtAuthorizationHandler(IHttpContextAccessor httpContextAccessor)
        {
            _httpContextAccessor = httpContextAccessor;
        }

        protected override async Task<HttpResponseMessage> SendAsync(HttpRequestMessage request, CancellationToken cancellationToken)
        {
            var contexto = _httpContextAccessor.HttpContext;
            var token = contexto?.User?.FindFirst(AuthConstants.ClaimJwtToken)?.Value;

            if (!string.IsNullOrEmpty(token))
            {
                request.Headers.Authorization = new AuthenticationHeaderValue("Bearer", token);
            }

            var respuesta = await base.SendAsync(request, cancellationToken);

            if (contexto is not null && EsLicenciaVencida(respuesta))
            {
                contexto.Items[AuthConstants.ItemLicenciaVencida] = true;
            }

            return respuesta;
        }

        /// <summary>403 con la cabecera X-Licencia-Codigo: LICENCIA_VENCIDA (la pone el bloqueo por licencia de la API).</summary>
        public static bool EsLicenciaVencida(HttpResponseMessage respuesta) =>
            respuesta.StatusCode == HttpStatusCode.Forbidden
            && respuesta.Headers.TryGetValues(AuthConstants.CabeceraLicenciaCodigo, out var valores)
            && valores.Contains(AuthConstants.CodigoLicenciaVencida);
    }
}
