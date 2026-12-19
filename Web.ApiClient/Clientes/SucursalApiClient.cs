using Web.ApiClient.Dtos;
using Web.ApiClient.Dtos.Sucursal;

namespace Web.ApiClient.Clientes
{
    public class SucursalApiClient : ApiClientBase, ISucursalApiClient
    {
        private const string Recurso = "api/Sucursal";

        public SucursalApiClient(HttpClient http) : base(http) { }

        public Task<Respuesta<IEnumerable<SucursalDTO>>> ObtenerTodoAsync() =>
            GetAsync<IEnumerable<SucursalDTO>>(Recurso);

        public Task<Respuesta<SucursalDTO>> ObtenerAsync(string codigo) =>
            GetAsync<SucursalDTO>($"{Recurso}/{Uri.EscapeDataString(codigo)}");

        public Task<Respuesta<bool>> InsertarAsync(SucursalCrearDTO dto) =>
            PostAsync<bool>(Recurso, dto);

        public Task<Respuesta<bool>> ActualizarAsync(string codigo, SucursalActualizarDTO dto) =>
            PutAsync<bool>($"{Recurso}/{Uri.EscapeDataString(codigo)}", dto);

        public Task<Respuesta<bool>> EliminarAsync(string codigo) =>
            DeleteAsync<bool>($"{Recurso}/{Uri.EscapeDataString(codigo)}");

        public Task<Respuesta<IEnumerable<SucursalSelectorDTO>>> ObtenerSelectorAsync() =>
            GetAsync<IEnumerable<SucursalSelectorDTO>>($"{Recurso}/Selector");
    }
}
