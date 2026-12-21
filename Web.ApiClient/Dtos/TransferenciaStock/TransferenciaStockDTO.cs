namespace Web.ApiClient.Dtos.TransferenciaStock
{
    public class TransferenciaStockDTO
    {
        public int Entry { get; set; }
        public int NumDoc { get; set; }
        public int Serie { get; set; }
        public string? NombreSerie { get; set; }
        public string? NumManual { get; set; }
        public string? EstadoDoc { get; set; }
        public string? EstadoInv { get; set; }
        public string? Cancelado { get; set; }
        public string? TipoObjeto { get; set; }
        public DateTime? FechaDoc { get; set; }
        public DateTime? FechaContab { get; set; }
        public DateTime? FechaCancelado { get; set; }
        public string? Referencia { get; set; }
        public string? Comentario { get; set; }
        public string? CodAlmacenOrigen { get; set; }
        public string? NombreAlmacenOrigen { get; set; }
        public string? CodAlmacenDestino { get; set; }
        public string? NombreAlmacenDestino { get; set; }
        public string? CodSucursal { get; set; }
        public string? NombreSucursal { get; set; }
    }
}
