namespace Web.ApiClient.Dtos.Lote
{
    public class LoteDisponibleDTO
    {
        public int Entry { get; set; }
        public string CodLote { get; set; } = "";
        public decimal Disponible { get; set; }
        public DateTime FechaAdmision { get; set; }
        public DateTime? FechaFabricacion { get; set; }
        public DateTime? FechaVencimiento { get; set; }
        public string Estado { get; set; } = "L";
        public bool Vencido { get; set; }
        public int? DiasParaVencer { get; set; }
        /// <summary>"VENCIDO", "POR_VENCER" o null.</summary>
        public string? AvisoVencimiento { get; set; }
    }
}
