using Web.ApiClient.Dtos;
using Web.ApiClient.Dtos.Licencia;

namespace Web.ApiClient.Clientes
{
    public interface ILicenciaApiClient
    {
        Task<Respuesta<LicenciaEstadoDTO>> ObtenerAsync();
        Task<Respuesta<LicenciaDetalleDTO>> ObtenerDetalleAsync();
        Task<Respuesta<bool>> GuardarClaveAsync(string clave);
        Task<Respuesta<bool>> GuardarArchivoAsync(string texto);
        Task<Respuesta<bool>> SincronizarAsync();
    }
}
