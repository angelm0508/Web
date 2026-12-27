namespace Web.ApiClient.Dtos.Lote
{
    /// <summary>Lote propuesto, con su aviso de vencimiento.</summary>
    public class LotePropuestaItemDTO : LoteCantidadDTO
    {
        public int? DiasParaVencer { get; set; }
        /// <summary>"VENCIDO", "POR_VENCER" o null.</summary>
        public string? AvisoVencimiento { get; set; }
    }

    public class LotePropuestaDTO
    {
        public List<LotePropuestaItemDTO> Lotes { get; set; } = new();
        public decimal Faltante { get; set; }
        public decimal DisponibleUtilizable { get; set; }
    }
}
