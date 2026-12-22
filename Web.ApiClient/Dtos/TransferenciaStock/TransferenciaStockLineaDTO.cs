using Web.ApiClient.Dtos.Lote;

namespace Web.ApiClient.Dtos.TransferenciaStock
{
    public class TransferenciaStockLineaDTO
    {
        public int Entry { get; set; }
        public int NoLinea { get; set; }
        public string? CodArticulo { get; set; }
        public string? Descripcion { get; set; }
        public decimal? Cantidad { get; set; }
        public string? CodAlmacenOrigen { get; set; }
        public string? CodAlmacenDestino { get; set; }
        public int? UomEntry { get; set; }
        public string? UomCodigo { get; set; }
        public decimal FactorUom { get; set; } = 1m;
        public decimal? CantidadBase { get; set; }
        public List<LoteCantidadDTO>? Lotes { get; set; }
    }
}
