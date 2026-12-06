using Web.ApiClient.Dtos;
using Web.ApiClient.Dtos.DocumentoEmpleado;

namespace Web.ApiClient.Clientes
{
    public interface IDocumentoEmpleadoApiClient
    {
        /// <summary>Cambia (o quita) el empleado de un documento abierto. <paramref name="tipo"/> es el recurso de auditoría (p. ej. "facturas"); Dato indica si hubo cambio.</summary>
        Task<Respuesta<bool>> AsignarAsync(string tipo, int entry, AsignarEmpleadoDTO dto);
    }
}
