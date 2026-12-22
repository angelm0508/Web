namespace Web.ApiClient.Dtos.Lote
{
    public class LoteCantidadDTO
    {
        public string CodLote { get; set; } = "";
        public decimal Cantidad { get; set; }
        public DateTime? FechaFabricacion { get; set; }
        public DateTime? FechaVencimiento { get; set; }
        public string? Notas { get; set; }
    }
}
