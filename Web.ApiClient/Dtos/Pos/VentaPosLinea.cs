using Web.ApiClient.Dtos.Lote;

namespace Web.ApiClient.Dtos.Pos
{
    public class VentaPosLinea
    {
        public string CodArticulo { get; set; } = string.Empty;
        public decimal Cantidad { get; set; }
        /// <summary>Opcional: sin lotes, la API reparte por vencimiento.</summary>
        public List<LoteCantidadDTO>? Lotes { get; set; }
    }
}
