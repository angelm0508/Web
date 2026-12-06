using Web.ApiClient.Dtos;
using Web.ApiClient.Dtos.Auditoria;

namespace Web.ApiClient.Clientes
{
    public interface IAuditoriaApiClient
    {
        Task<Respuesta<AuditoriaDTO>> ObtenerAsync(string recurso, string id);
    }
}
