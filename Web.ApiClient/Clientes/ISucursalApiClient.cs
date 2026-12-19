using Web.ApiClient.Dtos;
using Web.ApiClient.Dtos.Sucursal;

namespace Web.ApiClient.Clientes
{
    public interface ISucursalApiClient
    {
        Task<Respuesta<IEnumerable<SucursalDTO>>> ObtenerTodoAsync();
        Task<Respuesta<SucursalDTO>> ObtenerAsync(string codigo);
        Task<Respuesta<bool>> InsertarAsync(SucursalCrearDTO dto);
        Task<Respuesta<bool>> ActualizarAsync(string codigo, SucursalActualizarDTO dto);
        Task<Respuesta<bool>> EliminarAsync(string codigo);
        Task<Respuesta<IEnumerable<SucursalSelectorDTO>>> ObtenerSelectorAsync();
    }
}
