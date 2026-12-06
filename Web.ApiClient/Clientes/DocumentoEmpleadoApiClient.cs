using Web.ApiClient.Dtos;
using Web.ApiClient.Dtos.DocumentoEmpleado;

namespace Web.ApiClient.Clientes
{
    public class DocumentoEmpleadoApiClient : ApiClientBase, IDocumentoEmpleadoApiClient
    {
        private const string Recurso = "api/DocumentoEmpleado";

        public DocumentoEmpleadoApiClient(HttpClient http) : base(http) { }

        public Task<Respuesta<bool>> AsignarAsync(string tipo, int entry, AsignarEmpleadoDTO dto) =>
            PutAsync<bool>($"{Recurso}/{Uri.EscapeDataString(tipo)}/{entry}", dto);
    }
}
