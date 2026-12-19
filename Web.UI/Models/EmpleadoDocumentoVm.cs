namespace Web.UI.Models
{
    /// <summary>
    /// Modelo del parcial _EmpleadoDocumento: el tipo de documento (recurso de api/DocumentoEmpleado, p. ej. "facturas"),
    /// su clave (Entry; nulo al crear), el empleado guardado (código y nombre), si el formulario es de edición/consulta,
    /// si el documento sigue abierto (ni cancelado ni cerrado) y si el usuario tiene Actualizar en el módulo.
    /// Clase: ancho de la columna del campo en el formulario (por defecto col-md-4; col-md-6 en el encabezado de dos columnas).
    /// </summary>
    public record EmpleadoDocumentoVm(string Tipo, int? Entry, string? Codigo, string? Nombre, bool EsEdicion, bool Abierto, bool PuedeActualizar, string Clase = "col-md-4");
}
