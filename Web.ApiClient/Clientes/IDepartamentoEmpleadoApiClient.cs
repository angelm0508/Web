using Web.ApiClient.Dtos;
using Web.ApiClient.Dtos.DepartamentoEmpleado;

namespace Web.ApiClient.Clientes
{
    public interface IDepartamentoEmpleadoApiClient
    {
        Task<Respuesta<IEnumerable<DepartamentoEmpleadoDTO>>> ObtenerTodoAsync();
        Task<Respuesta<DepartamentoEmpleadoDTO>> ObtenerAsync(int entry);
        Task<Respuesta<int>> InsertarAsync(DepartamentoEmpleadoCrearDTO dto);
        Task<Respuesta<bool>> ActualizarAsync(int entry, DepartamentoEmpleadoActualizarDTO dto);
        Task<Respuesta<bool>> EliminarAsync(int entry);
    }
}
