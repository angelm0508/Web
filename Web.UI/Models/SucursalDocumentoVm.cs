namespace Web.UI.Models
{
    /// <summary>Datos del campo «Sucursal» de un formulario de documento (parcial _SucursalDocumento).
    /// Clase: ancho de la columna del campo en el formulario (por defecto col-md-3; col-md-6 en el encabezado de dos columnas).</summary>
    public record SucursalDocumentoVm(string? Codigo, string? Nombre, bool EsEdicion, string Clase = "col-md-3");
}
