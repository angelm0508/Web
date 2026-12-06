using Web.ApiClient.Dtos;
using Web.ApiClient.Dtos.Empleado;

namespace Web.ApiClient.Clientes
{
    public class EmpleadoApiClient : ApiClientBase, IEmpleadoApiClient
    {
        private const string Recurso = "api/Empleado";

        public EmpleadoApiClient(HttpClient http) : base(http) { }

        public Task<Respuesta<IEnumerable<EmpleadoDTO>>> ObtenerTodoAsync() =>
            GetAsync<IEnumerable<EmpleadoDTO>>(Recurso);

        public Task<Respuesta<EmpleadoDTO>> ObtenerAsync(string codigo) =>
            GetAsync<EmpleadoDTO>($"{Recurso}/{Uri.EscapeDataString(codigo)}");

        public Task<Respuesta<bool>> InsertarAsync(EmpleadoCrearDTO dto) =>
            PostAsync<bool>(Recurso, dto);

        public Task<Respuesta<bool>> ActualizarAsync(string codigo, EmpleadoActualizarDTO dto) =>
            PutAsync<bool>($"{Recurso}/{Uri.EscapeDataString(codigo)}", dto);

        public Task<Respuesta<bool>> EliminarAsync(string codigo) =>
            DeleteAsync<bool>($"{Recurso}/{Uri.EscapeDataString(codigo)}");

        public Task<Respuesta<IEnumerable<EmpleadoSelectorDTO>>> SelectorAsync(bool incluirInactivos) =>
            GetAsync<IEnumerable<EmpleadoSelectorDTO>>($"{Recurso}/Selector?incluirInactivos={(incluirInactivos ? "true" : "false")}");

        public Task<Respuesta<EmpleadoSelectorDTO?>> ActualAsync() =>
            GetAsync<EmpleadoSelectorDTO?>($"{Recurso}/Actual");
    }
}
