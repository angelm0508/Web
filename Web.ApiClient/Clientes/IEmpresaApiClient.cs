using Web.ApiClient.Dtos;
using Web.ApiClient.Dtos.Empresa;

namespace Web.ApiClient.Clientes
{
    public interface IEmpresaApiClient
    {
        Task<Respuesta<EmpresaDTO>> ObtenerAsync();
        Task<Respuesta<bool>> GuardarAsync(EmpresaGuardarDTO dto);
        Task<Respuesta<bool>> GuardarLogoAsync(string nombreArchivo, string contentType, byte[] contenido);
        Task<Respuesta<bool>> QuitarLogoAsync();
        /// <summary>Anónimo en la API: nombre para documentos y si hay logo.</summary>
        Task<Respuesta<EmpresaPublicaDTO>> ObtenerPublicaAsync();
        /// <summary>Anónimo en la API: bytes y tipo del logo; <c>Resultado = false</c> si no hay logo o falla la llamada.</summary>
        Task<Respuesta<LogoDTO>> ObtenerLogoAsync();
    }
}
