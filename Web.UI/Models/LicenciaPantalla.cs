using Web.ApiClient.Dtos.Licencia;

namespace Web.UI.Models
{
    public class LicenciaPantalla
    {
        public LicenciaDetalleDTO? Detalle { get; set; }
        public LicenciaEstadoDTO? Estado { get; set; }
        public bool PuedeVer { get; set; }
        public bool PuedeEditar { get; set; }
        public string? Error { get; set; }

        /// <summary>El estado que se muestra: el detalle si hay permiso, si no el resumen.</summary>
        public LicenciaEstadoDTO? Resumen => Detalle ?? Estado;
    }
}
