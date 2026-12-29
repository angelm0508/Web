using Web.ApiClient.Dtos;
using Web.ApiClient.Dtos.DireccionDocumento;
using Web.ApiClient.Dtos.DireccionSocioNegocio;

namespace Web.ApiClient.Clientes
{
    /// <summary>Direcciones que precargan los formularios de documentos.</summary>
    public interface IDireccionDocumentoApiClient
    {
        Task<Respuesta<IEnumerable<DireccionSocioNegocioDTO>>> DeSocioAsync(string codigoSn);
        /// <summary>Direccion de recepcion propia para compras; `Dato` nulo si no hay ninguna.</summary>
        Task<Respuesta<DireccionDocumentoDTO>> RecepcionAsync(string? codSucursal);
    }
}
