namespace Web.ApiClient.Dtos.Lote
{
    public class LoteActualizarDTO
    {
        public DateTime? FechaFabricacion { get; set; }
        public DateTime? FechaVencimiento { get; set; }
        public string Estado { get; set; } = "L";
        public string? Notas { get; set; }
    }
}
