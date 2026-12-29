using Web.ApiClient.Dtos;
using Web.ApiClient.Dtos.DireccionDocumento;
using Web.ApiClient.Dtos.DireccionSocioNegocio;

namespace Web.ApiClient.Clientes
{
    public class DireccionDocumentoApiClient : ApiClientBase, IDireccionDocumentoApiClient
    {
        private const string Recurso = "api/DireccionDocumento";

        public DireccionDocumentoApiClient(HttpClient http) : base(http) { }

        public Task<Respuesta<IEnumerable<DireccionSocioNegocioDTO>>> DeSocioAsync(string codigoSn) =>
            GetAsync<IEnumerable<DireccionSocioNegocioDTO>>($"{Recurso}/DeSocio?codigoSn={Uri.EscapeDataString(codigoSn)}");

        public Task<Respuesta<DireccionDocumentoDTO>> RecepcionAsync(string? codSucursal) =>
            GetAsync<DireccionDocumentoDTO>($"{Recurso}/Recepcion?codSucursal={Uri.EscapeDataString(codSucursal ?? "")}");
    }
}
