using System.ComponentModel.DataAnnotations;
using Web.ApiClient.Dtos.EntradaMercanciaDetalle;

namespace Web.ApiClient.Dtos.EntradaMercancia
{
    public class EntradaMercanciaCrearDTO
    {
        // Requerido solo para series "Manual" -- para series autogeneradas la API calcula el
        // siguiente número al registrar la entrada de mercancía, así que aquí no puede ser obligatorio.
        public int? NumDoc { get; set; }

        [Required(ErrorMessage = "{0} campo no debe de estar vacio.")]
        public int Serie { get; set; }

        public string? NumManual { get; set; }
        public DateTime? FechaDoc { get; set; }
        public DateTime? FechaContab { get; set; }
        public string? Referencia { get; set; }
        public string? Comentario { get; set; }
        /// <summary>Sucursal del documento (opcional al crear: la serie o la sucursal activa única la resuelven). Fija después de guardar.</summary>
        public string? CodSucursal { get; set; }
        /// <summary>Solo para mostrar la sucursal guardada en el formulario; la API lo ignora.</summary>
        public string? NombreSucursal { get; set; }
        public string? Cancelado { get; set; }
        public List<EntradaMercanciaDetalleCrearDTO> Lineas { get; set; } = new();
    }
}
