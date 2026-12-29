namespace Web.ApiClient.Dtos.PagoDeDocumento
{
    /// <summary>Pago vigente aplicado a una factura de venta o de compra.</summary>
    public class PagoDeDocumentoDTO
    {
        public int Entry { get; set; }
        public int NumDoc { get; set; }
        public DateTime? FechaDoc { get; set; }
        public decimal MontoAplicado { get; set; }
        public string FormasPago { get; set; } = "";
        public string Referencias { get; set; } = "";
    }
}
