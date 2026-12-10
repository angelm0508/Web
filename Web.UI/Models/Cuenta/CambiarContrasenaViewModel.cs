using System.ComponentModel.DataAnnotations;

namespace Web.UI.Models.Cuenta
{
    public class CambiarContrasenaViewModel
    {
        [Required(ErrorMessage = "La contraseña actual es requerida.")]
        [DataType(DataType.Password)]
        [Display(Name = "Contraseña actual")]
        public string PasswordActual { get; set; } = string.Empty;

        [Required(ErrorMessage = "La nueva contraseña es requerida.")]
        [MinLength(8, ErrorMessage = "La contraseña debe tener al menos 8 caracteres.")]
        [DataType(DataType.Password)]
        [Display(Name = "Nueva contraseña")]
        public string PasswordNueva { get; set; } = string.Empty;

        [Required(ErrorMessage = "La confirmación de la contraseña es requerida.")]
        [Compare(nameof(PasswordNueva), ErrorMessage = "La nueva contraseña y su confirmación no coinciden.")]
        [DataType(DataType.Password)]
        [Display(Name = "Confirmar nueva contraseña")]
        public string ConfirmarPassword { get; set; } = string.Empty;

        /// <summary>true cuando el administrador exige el cambio (la sesión trae CambiarPassword=S).</summary>
        public bool Obligatorio { get; set; }
    }
}
