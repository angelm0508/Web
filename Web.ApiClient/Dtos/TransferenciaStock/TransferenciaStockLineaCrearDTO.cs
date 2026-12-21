namespace Web.ApiClient.Dtos.TransferenciaStock
{
    public class TransferenciaStockLineaCrearDTO
    {
        public string? CodArticulo { get; set; }
        public string? Descripcion { get; set; }
        public decimal? Cantidad { get; set; }
        public string? CodAlmacenOrigen { get; set; }
        public string? CodAlmacenDestino { get; set; }
        public int? UomEntry { get; set; }
    }
}
