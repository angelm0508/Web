using Web.ApiClient.Dtos;
using Web.ApiClient.Dtos.Auditoria;

namespace Web.ApiClient.Clientes
{
    public class AuditoriaApiClient : ApiClientBase, IAuditoriaApiClient
    {
        private const string Recurso = "api/Auditoria";

        public AuditoriaApiClient(HttpClient http) : base(http) { }

        public Task<Respuesta<AuditoriaDTO>> ObtenerAsync(string recurso, string id) =>
            GetAsync<AuditoriaDTO>($"{Recurso}/{Uri.EscapeDataString(recurso)}/{Uri.EscapeDataString(id)}");
    }
}
