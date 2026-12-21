using Web.ApiClient.Dtos;
using Web.ApiClient.Dtos.TransferenciaStock;

namespace Web.ApiClient.Clientes
{
    public class TransferenciaStockApiClient : ApiClientBase, ITransferenciaStockApiClient
    {
        private const string Recurso = "api/TransferenciaStock";

        public TransferenciaStockApiClient(HttpClient http) : base(http) { }

        public Task<Respuesta<IEnumerable<TransferenciaStockDTO>>> ObtenerTodoAsync() =>
            GetAsync<IEnumerable<TransferenciaStockDTO>>(Recurso);

        public Task<Respuesta<TransferenciaStockDTO>> ObtenerAsync(int entry) =>
            GetAsync<TransferenciaStockDTO>($"{Recurso}/{entry}");

        public Task<Respuesta<IEnumerable<TransferenciaStockLineaDTO>>> ObtenerLineasAsync(int entry) =>
            GetAsync<IEnumerable<TransferenciaStockLineaDTO>>($"{Recurso}/{entry}/Lineas");

        public Task<Respuesta<decimal>> DisponibleAsync(string articulo, string almacen) =>
            GetAsync<decimal>($"{Recurso}/Disponible?articulo={Uri.EscapeDataString(articulo ?? "")}&almacen={Uri.EscapeDataString(almacen ?? "")}");

        public Task<Respuesta<int>> InsertarAsync(TransferenciaStockCrearDTO dto) =>
            PostAsync<int>(Recurso, dto);

        public Task<Respuesta<bool>> ActualizarAsync(int entry, TransferenciaStockActualizarDTO dto) =>
            PutAsync<bool>($"{Recurso}/{entry}", dto);
    }
}
