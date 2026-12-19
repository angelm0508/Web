namespace Web.ApiClient.Dtos.PagoEfectuado
{
    public class PagoEfectuadoCrearDTO
    {
        public int Serie { get; set; }
        public int NumDoc { get; set; }
        public DateTime? FechaDoc { get; set; }
        public string? CodigoSn { get; set; }
        /// <summary>Sucursal del pago (opcional al crear: la serie o la sucursal activa única la resuelven). Fija después de guardar.</summary>
        public string? CodSucursal { get; set; }
        public string? Comentario { get; set; }
        public List<PagoEfectuadoFacturaCrearDTO> Facturas { get; set; } = new();
        public List<PagoEfectuadoMedioCrearDTO> Medios { get; set; } = new();
    }
}
