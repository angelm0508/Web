namespace Web.ApiClient.Dtos.Auditoria
{
    /// <summary>Quién y cuándo creó y actualizó un registro; todo nulo si no hay dato.</summary>
    public class AuditoriaDTO
    {
        public string? CreadoPorCodigo { get; set; }
        public string? CreadoPorNombre { get; set; }
        public DateTime? FechaCreacion { get; set; }
        public string? ActualizadoPorCodigo { get; set; }
        public string? ActualizadoPorNombre { get; set; }
        public DateTime? FechaActualizacion { get; set; }
    }
}
