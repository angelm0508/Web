using System.ComponentModel.DataAnnotations;
using Web.ApiClient.Dtos.Lote;

namespace Web.ApiClient.Dtos.EntregaCompraDetalle
{
    public class EntregaCompraDetalleCrearDTO
    {
        [Required(ErrorMessage = "{0} campo no debe de estar vacio.")]
        public int Entry { get; set; }

        public int? TipoDocDestino { get; set; }
        public int? DocDestinoEntry { get; set; }
        public int? BaseRef { get; set; }
        public int? BaseTipo { get; set; }
        public int? BaseEntry { get; set; }
        public int? BaseLinea { get; set; }
        public string? EstadoLinea { get; set; }
        public string? CodArticulo { get; set; }
        public string? Descripcion { get; set; }
        public decimal? Cantidad { get; set; }
        public decimal? Precio { get; set; }
        public decimal? PrecioBruto { get; set; }
        public decimal? PrctjeDesc { get; set; }
        public string? CodigoImpuesto { get; set; }
        public decimal? Impuesto { get; set; }
        public decimal? TotalLinea { get; set; }
        public string? TipoObjeto { get; set; }
        public string? CodAlmacen { get; set; }
        public int? UomEntry { get; set; }
        public List<LoteCantidadDTO>? Lotes { get; set; }
    }
}
