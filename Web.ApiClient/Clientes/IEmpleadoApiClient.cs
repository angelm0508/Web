using Web.ApiClient.Dtos;
using Web.ApiClient.Dtos.Empleado;

namespace Web.ApiClient.Clientes
{
    public interface IEmpleadoApiClient
    {
        Task<Respuesta<IEnumerable<EmpleadoDTO>>> ObtenerTodoAsync();
        Task<Respuesta<EmpleadoDTO>> ObtenerAsync(string codigo);
        Task<Respuesta<bool>> InsertarAsync(EmpleadoCrearDTO dto);
        Task<Respuesta<bool>> ActualizarAsync(string codigo, EmpleadoActualizarDTO dto);
        Task<Respuesta<bool>> EliminarAsync(string codigo);
        /// <summary>Código y nombre completo de los empleados (cualquier usuario autenticado, sin módulo).</summary>
        Task<Respuesta<IEnumerable<EmpleadoSelectorDTO>>> SelectorAsync(bool incluirInactivos);
        /// <summary>El empleado activo enlazado al usuario actual; <c>Dato = null</c> si no tiene.</summary>
        Task<Respuesta<EmpleadoSelectorDTO?>> ActualAsync();
    }
}
