using Web.ApiClient.Dtos;
using Web.ApiClient.Dtos.Licencia;

namespace Web.ApiClient.Clientes
{
    public class LicenciaApiClient : ApiClientBase, ILicenciaApiClient
    {
        private const string Recurso = "api/Licencia";

        public LicenciaApiClient(HttpClient http) : base(http) { }

        public Task<Respuesta<LicenciaEstadoDTO>> ObtenerAsync() =>
            GetAsync<LicenciaEstadoDTO>(Recurso);

        public Task<Respuesta<LicenciaDetalleDTO>> ObtenerDetalleAsync() =>
            GetAsync<LicenciaDetalleDTO>($"{Recurso}/Detalle");

        public Task<Respuesta<bool>> GuardarClaveAsync(string clave) =>
            PutAsync<bool>($"{Recurso}/Clave", new { clave });

        // La API lee el texto de la licencia con [FromForm] (también acepta un archivo .lic; la Web ya lo convirtió a texto).
        public Task<Respuesta<bool>> GuardarArchivoAsync(string texto) =>
            PostFormAsync<bool>($"{Recurso}/Archivo", new[] { new KeyValuePair<string, string>("texto", texto) });

        public Task<Respuesta<bool>> SincronizarAsync() =>
            PostAsync<bool>($"{Recurso}/Sincronizar", new { });
    }
}
