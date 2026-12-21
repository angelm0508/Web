using Web.ApiClient.Dtos;
using Web.ApiClient.Dtos.TransferenciaStock;

namespace Web.ApiClient.Clientes
{
    public interface ITransferenciaStockApiClient
    {
        Task<Respuesta<IEnumerable<TransferenciaStockDTO>>> ObtenerTodoAsync();
        Task<Respuesta<TransferenciaStockDTO>> ObtenerAsync(int entry);
        Task<Respuesta<IEnumerable<TransferenciaStockLineaDTO>>> ObtenerLineasAsync(int entry);
        Task<Respuesta<decimal>> DisponibleAsync(string articulo, string almacen);
        Task<Respuesta<int>> InsertarAsync(TransferenciaStockCrearDTO dto);
        Task<Respuesta<bool>> ActualizarAsync(int entry, TransferenciaStockActualizarDTO dto);
    }
}
