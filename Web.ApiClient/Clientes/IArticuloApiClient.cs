using Web.ApiClient.Dtos;
using Web.ApiClient.Dtos.Articulo;
using Web.ApiClient.Dtos.Precio;

namespace Web.ApiClient.Clientes
{
    public interface IArticuloApiClient
    {
        Task<Respuesta<IEnumerable<ArticuloDTO>>> ObtenerTodoAsync();
        Task<Respuesta<ArticuloDTO>> ObtenerAsync(string codigo);
        Task<Respuesta<string>> InsertarAsync(ArticuloCrearDTO dto);
        Task<Respuesta<bool>> ActualizarAsync(string codigo, ArticuloActualizarDTO dto);
        Task<Respuesta<bool>> EliminarAsync(string codigo);
        Task<Respuesta<IEnumerable<ArticuloDTO>>> ObtenerContenganNombreAsync(string nombre);
        Task<Respuesta<IEnumerable<ArticuloDTO>>> ObtenerContenganCodigoAsync(string codigo);
        Task<Respuesta<PrecioResueltoDTO>> ObtenerPrecioAsync(string codigo, int? listaPrecio, bool compra = false);
        Task<Respuesta<IEnumerable<ArticuloAlmacenDTO>>> ObtenerAlmacenesAsync(string codigo);
        Task<Respuesta<bool>> GuardarAlmacenesAsync(string codigo, IEnumerable<ArticuloAlmacenGuardarDTO> filas);
        Task<Respuesta<IEnumerable<AlmacenBajoMinimoDTO>>> ObtenerAlmacenesBajoMinimoAsync();
        Task<Respuesta<UnidadesArticuloDTO>> ObtenerUnidadesAsync(string codigo);
    }
}
