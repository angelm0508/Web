using System.ComponentModel.DataAnnotations;

namespace Web.ApiClient.Dtos.Sucursal
{
    public class SucursalActualizarDTO
    {
        [Display(Name = "Nombre")]
        [Required(ErrorMessage = "El campo {0} es requerido.")]
        public string? Nombre { get; set; }

        [Display(Name = "Activa")]
        public string? Activa { get; set; }

        [Display(Name = "Calle")]
        public string? Calle { get; set; }

        [Display(Name = "Código postal")]
        public string? CodigoPostal { get; set; }

        [Display(Name = "País")]
        public string? Pais { get; set; }

        [Display(Name = "Departamento")]
        public string? Departamento { get; set; }

        [Display(Name = "Municipio")]
        public string? Municipio { get; set; }

        [Display(Name = "Teléfono")]
        public string? Telefono { get; set; }
    }
}
