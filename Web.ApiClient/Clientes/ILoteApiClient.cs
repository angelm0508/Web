using Web.ApiClient.Dtos;
using Web.ApiClient.Dtos.Lote;

namespace Web.ApiClient.Clientes
{
    public interface ILoteApiClient
    {
        Task<Respuesta<IEnumerable<LoteDTO>>> ListarAsync(string? articulo, string? estado, int? vencenEnDias, bool vencidos, bool conExistencia);
        Task<Respuesta<LoteResumenVencimientoDTO>> ResumenAsync();
        Task<Respuesta<LoteDetalleDTO>> ObtenerAsync(string articulo, string lote);
        Task<Respuesta<bool>> ActualizarAsync(string articulo, string lote, LoteActualizarDTO dto);
        Task<Respuesta<IEnumerable<LoteDisponibleDTO>>> DisponiblesAsync(string articulo, string almacen, DateTime? fecha);
        Task<Respuesta<LotePropuestaDTO>> PropuestaAsync(string articulo, string almacen, decimal cantidad, DateTime? fecha);
        Task<Respuesta<LotePropuestaDTO>> PropuestaDevolucionAsync(string articulo, string almacen, decimal cantidad, DateTime? fecha, int? facturaCompraBase);
        Task<Respuesta<LotePropuestaDTO>> PropuestaDevolucionClienteAsync(string articulo, string almacen, decimal cantidad, int? facturaBase);
    }
}
