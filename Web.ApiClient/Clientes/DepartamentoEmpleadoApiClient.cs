using Web.ApiClient.Dtos;
using Web.ApiClient.Dtos.DepartamentoEmpleado;

namespace Web.ApiClient.Clientes
{
    public class DepartamentoEmpleadoApiClient : ApiClientBase, IDepartamentoEmpleadoApiClient
    {
        private const string Recurso = "api/DepartamentoEmpleado";

        public DepartamentoEmpleadoApiClient(HttpClient http) : base(http) { }

        public Task<Respuesta<IEnumerable<DepartamentoEmpleadoDTO>>> ObtenerTodoAsync() =>
            GetAsync<IEnumerable<DepartamentoEmpleadoDTO>>(Recurso);

        public Task<Respuesta<DepartamentoEmpleadoDTO>> ObtenerAsync(int entry) =>
            GetAsync<DepartamentoEmpleadoDTO>($"{Recurso}/{entry}");

        public Task<Respuesta<int>> InsertarAsync(DepartamentoEmpleadoCrearDTO dto) =>
            PostAsync<int>(Recurso, dto);

        public Task<Respuesta<bool>> ActualizarAsync(int entry, DepartamentoEmpleadoActualizarDTO dto) =>
            PutAsync<bool>($"{Recurso}/{entry}", dto);

        public Task<Respuesta<bool>> EliminarAsync(int entry) =>
            DeleteAsync<bool>($"{Recurso}/{entry}");
    }
}
