using Web.ApiClient.Dtos;
using Web.ApiClient.Dtos.Empresa;

namespace Web.ApiClient.Clientes
{
    public class EmpresaApiClient : ApiClientBase, IEmpresaApiClient
    {
        private const string Recurso = "api/Empresa";

        public EmpresaApiClient(HttpClient http) : base(http) { }

        public Task<Respuesta<EmpresaDTO>> ObtenerAsync() =>
            GetAsync<EmpresaDTO>(Recurso);

        public Task<Respuesta<bool>> GuardarAsync(EmpresaGuardarDTO dto) =>
            PutAsync<bool>(Recurso, dto);

        // La API espera un único archivo en el campo "archivo".
        public Task<Respuesta<bool>> GuardarLogoAsync(string nombreArchivo, string contentType, byte[] contenido) =>
            PutArchivoAsync<bool>($"{Recurso}/Logo", "archivo", nombreArchivo, contentType, contenido);

        public Task<Respuesta<bool>> QuitarLogoAsync() =>
            DeleteAsync<bool>($"{Recurso}/Logo");

        public Task<Respuesta<EmpresaPublicaDTO>> ObtenerPublicaAsync() =>
            GetAsync<EmpresaPublicaDTO>($"{Recurso}/Publica");

        public async Task<Respuesta<LogoDTO>> ObtenerLogoAsync()
        {
            var (ok, contenido, contentType, eTag) = await GetBytesAsync($"{Recurso}/Logo");
            if (!ok || contenido is null || contenido.Length == 0)
            {
                return new Respuesta<LogoDTO> { Resultado = false, Mensaje = "La empresa no tiene logo." };
            }

            return new Respuesta<LogoDTO>
            {
                Resultado = true,
                Dato = new LogoDTO
                {
                    Contenido = contenido,
                    ContentType = string.IsNullOrWhiteSpace(contentType) ? "application/octet-stream" : contentType,
                    ETag = eTag
                }
            };
        }
    }
}
