using Web.ApiClient.Dtos;
using Web.ApiClient.Dtos.Articulo;
using Web.ApiClient.Dtos.Precio;

namespace Web.ApiClient.Clientes
{
    public class ArticuloApiClient : ApiClientBase, IArticuloApiClient
    {
        private const string Recurso = "api/Articulo";

        public ArticuloApiClient(HttpClient http) : base(http) { }

        public Task<Respuesta<IEnumerable<ArticuloDTO>>> ObtenerTodoAsync() =>
            GetAsync<IEnumerable<ArticuloDTO>>(Recurso);

        public Task<Respuesta<ArticuloDTO>> ObtenerAsync(string codigo) =>
            GetAsync<ArticuloDTO>($"{Recurso}/{codigo}");

        public Task<Respuesta<string>> InsertarAsync(ArticuloCrearDTO dto) =>
            PostAsync<string>(Recurso, dto);

        public Task<Respuesta<bool>> ActualizarAsync(string codigo, ArticuloActualizarDTO dto) =>
            PutAsync<bool>($"{Recurso}/{codigo}", dto);

        public Task<Respuesta<bool>> EliminarAsync(string codigo) =>
            DeleteAsync<bool>($"{Recurso}/{codigo}");

        public Task<Respuesta<IEnumerable<ArticuloDTO>>> ObtenerContenganNombreAsync(string nombre) =>
            GetAsync<IEnumerable<ArticuloDTO>>($"{Recurso}/ContengaNombre/{Uri.EscapeDataString(nombre)}");

        public Task<Respuesta<IEnumerable<ArticuloDTO>>> ObtenerContenganCodigoAsync(string codigo) =>
            GetAsync<IEnumerable<ArticuloDTO>>($"{Recurso}/ContengaCodigo/{Uri.EscapeDataString(codigo)}");

        public Task<Respuesta<PrecioResueltoDTO>> ObtenerPrecioAsync(string codigo, int? listaPrecio, bool compra = false)
        {
            var ruta = $"{Recurso}/{Uri.EscapeDataString(codigo)}/Precio";
            var parametros = new List<string>();
            if (listaPrecio.HasValue) parametros.Add($"listaPrecio={listaPrecio.Value}");
            if (compra) parametros.Add("compra=true");
            if (parametros.Count > 0) ruta += "?" + string.Join("&", parametros);
            return GetAsync<PrecioResueltoDTO>(ruta);
        }

        public Task<Respuesta<IEnumerable<ArticuloAlmacenDTO>>> ObtenerAlmacenesAsync(string codigo) =>
            GetAsync<IEnumerable<ArticuloAlmacenDTO>>($"{Recurso}/{Uri.EscapeDataString(codigo)}/Almacenes");

        public Task<Respuesta<bool>> GuardarAlmacenesAsync(string codigo, IEnumerable<ArticuloAlmacenGuardarDTO> filas) =>
            PutAsync<bool>($"{Recurso}/{Uri.EscapeDataString(codigo)}/Almacenes", filas);

        public Task<Respuesta<IEnumerable<AlmacenBajoMinimoDTO>>> ObtenerAlmacenesBajoMinimoAsync() =>
            GetAsync<IEnumerable<AlmacenBajoMinimoDTO>>($"{Recurso}/Almacenes/BajoMinimo");

        public Task<Respuesta<UnidadesArticuloDTO>> ObtenerUnidadesAsync(string codigo) =>
            GetAsync<UnidadesArticuloDTO>($"{Recurso}/{Uri.EscapeDataString(codigo)}/Unidades");
    }
}
