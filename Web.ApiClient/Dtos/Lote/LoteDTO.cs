namespace Web.ApiClient.Dtos.Lote
{
    public class LoteDTO
    {
        public int Entry { get; set; }
        public string CodArticulo { get; set; } = "";
        public string? NombreArticulo { get; set; }
        public string CodLote { get; set; } = "";
        public DateTime FechaAdmision { get; set; }
        public DateTime? FechaFabricacion { get; set; }
        public DateTime? FechaVencimiento { get; set; }
        public string Estado { get; set; } = "L";
        public string? Notas { get; set; }
        public decimal Existencia { get; set; }
        public bool Vencido { get; set; }
        public int? DiasParaVencer { get; set; }
        /// <summary>VENCIDO, POR_VENCER (según los días de la empresa) o nulo.</summary>
        public string? AvisoVencimiento { get; set; }
    }
}
