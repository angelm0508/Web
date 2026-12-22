namespace Web.ApiClient.Dtos.Lote
{
    public class LotePropuestaDTO
    {
        public List<LoteCantidadDTO> Lotes { get; set; } = new();
        public decimal Faltante { get; set; }
        public decimal DisponibleUtilizable { get; set; }
    }
}
