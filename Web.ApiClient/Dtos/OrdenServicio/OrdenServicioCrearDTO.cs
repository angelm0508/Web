namespace Web.ApiClient.Dtos.OrdenServicio
{
    public class OrdenServicioCrearDTO
    {
        // Requerido solo para series "Manual": para series autogeneradas la API calcula el siguiente número.
        public int? NumDoc { get; set; }
        public int Serie { get; set; }
        public DateTime? FechaDoc { get; set; }
        public DateTime? FechaIngreso { get; set; }
        public DateTime? FechaPromesa { get; set; }
        public string? CodigoSn { get; set; }
        public string? NombreSn { get; set; }
        public string? Direccion { get; set; }
        public string? MonedaDoc { get; set; }
        public int MotoEntry { get; set; }
        public string? CodMecanico { get; set; }
        public int? KmIngreso { get; set; }
        public string? FallaReportada { get; set; }
        public string? Diagnostico { get; set; }
        public string? Observaciones { get; set; }
        public string? Comentario { get; set; }
        /// <summary>Sucursal del documento (opcional al crear: la serie o la sucursal activa única la resuelven). Fija después de guardar.</summary>
        public string? CodSucursal { get; set; }
        /// <summary>Solo para mostrar la sucursal guardada en el formulario; la API lo ignora.</summary>
        public string? NombreSucursal { get; set; }
        public List<OrdenServicioDetalleCrearDTO> Lineas { get; set; } = new();
    }
}
