using Web.ApiClient.Dtos;
using Web.ApiClient.Dtos.Lote;

namespace Web.ApiClient.Clientes
{
    public class LoteApiClient : ApiClientBase, ILoteApiClient
    {
        private const string Recurso = "api/Lote";

        public LoteApiClient(HttpClient http) : base(http) { }

        // El numero de lote puede llevar '/': se codifica cada segmento y se conservan las barras (ruta catch-all de la API).
        private static string Ruta(string articulo, string lote) =>
            $"{Recurso}/{Uri.EscapeDataString(articulo)}/{string.Join("/", (lote ?? "").Split('/').Select(Uri.EscapeDataString))}";

        private static string Fecha(DateTime? f) => f.HasValue ? f.Value.ToString("yyyy-MM-dd") : "";

        public Task<Respuesta<IEnumerable<LoteDTO>>> ListarAsync(string? articulo, string? estado, int? vencenEnDias, bool vencidos, bool conExistencia) =>
            GetAsync<IEnumerable<LoteDTO>>(
                $"{Recurso}?articulo={Uri.EscapeDataString(articulo ?? "")}&estado={Uri.EscapeDataString(estado ?? "")}" +
                $"&vencenEnDias={vencenEnDias}&vencidos={vencidos.ToString().ToLowerInvariant()}&conExistencia={conExistencia.ToString().ToLowerInvariant()}");

        public Task<Respuesta<LoteResumenVencimientoDTO>> ResumenAsync() =>
            GetAsync<LoteResumenVencimientoDTO>($"{Recurso}/Resumen");

        public Task<Respuesta<LoteDetalleDTO>> ObtenerAsync(string articulo, string lote) =>
            GetAsync<LoteDetalleDTO>(Ruta(articulo, lote));

        public Task<Respuesta<bool>> ActualizarAsync(string articulo, string lote, LoteActualizarDTO dto) =>
            PutAsync<bool>(Ruta(articulo, lote), dto);

        public Task<Respuesta<IEnumerable<LoteDisponibleDTO>>> DisponiblesAsync(string articulo, string almacen, DateTime? fecha) =>
            GetAsync<IEnumerable<LoteDisponibleDTO>>(
                $"{Recurso}/Disponibles?articulo={Uri.EscapeDataString(articulo ?? "")}&almacen={Uri.EscapeDataString(almacen ?? "")}&fecha={Fecha(fecha)}");

        public Task<Respuesta<LotePropuestaDTO>> PropuestaAsync(string articulo, string almacen, decimal cantidad, DateTime? fecha) =>
            GetAsync<LotePropuestaDTO>(
                $"{Recurso}/Propuesta?articulo={Uri.EscapeDataString(articulo ?? "")}&almacen={Uri.EscapeDataString(almacen ?? "")}" +
                $"&cantidad={cantidad.ToString(System.Globalization.CultureInfo.InvariantCulture)}&fecha={Fecha(fecha)}");

        public Task<Respuesta<LotePropuestaDTO>> PropuestaDevolucionAsync(string articulo, string almacen, decimal cantidad, DateTime? fecha, int? facturaCompraBase) =>
            GetAsync<LotePropuestaDTO>(
                $"{Recurso}/Propuesta?articulo={Uri.EscapeDataString(articulo ?? "")}&almacen={Uri.EscapeDataString(almacen ?? "")}" +
                $"&cantidad={cantidad.ToString(System.Globalization.CultureInfo.InvariantCulture)}&fecha={Fecha(fecha)}" +
                $"&devolucion=true&facturaCompraBase={facturaCompraBase}");

        // La API no usa el almacen para proponer la devolucion del cliente, pero lo exige.
        public Task<Respuesta<LotePropuestaDTO>> PropuestaDevolucionClienteAsync(string articulo, string almacen, decimal cantidad, int? facturaBase) =>
            GetAsync<LotePropuestaDTO>(
                $"{Recurso}/Propuesta?articulo={Uri.EscapeDataString(articulo ?? "")}&almacen={Uri.EscapeDataString(almacen ?? "")}" +
                $"&cantidad={cantidad.ToString(System.Globalization.CultureInfo.InvariantCulture)}" +
                $"&devolucionCliente=true&facturaBase={facturaBase}");
    }
}
