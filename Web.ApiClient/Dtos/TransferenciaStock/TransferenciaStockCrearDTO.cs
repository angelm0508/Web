namespace Web.ApiClient.Dtos.TransferenciaStock
{
    public class TransferenciaStockCrearDTO
    {
        public int? NumDoc { get; set; }
        public int Serie { get; set; }
        public string? NumManual { get; set; }
        public DateTime? FechaDoc { get; set; }
        public DateTime? FechaContab { get; set; }
        public string? Referencia { get; set; }
        public string? Comentario { get; set; }
        public string? CodAlmacenOrigen { get; set; }
        public string? CodAlmacenDestino { get; set; }
        public List<TransferenciaStockLineaCrearDTO> Lineas { get; set; } = new();
    }
}
