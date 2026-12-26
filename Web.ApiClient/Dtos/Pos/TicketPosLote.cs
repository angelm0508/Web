namespace Web.ApiClient.Dtos.Pos
{
    public class TicketPosLote
    {
        public string CodLote { get; set; } = string.Empty;
        public decimal Cantidad { get; set; }
        public DateTime? FechaVencimiento { get; set; }
    }
}
