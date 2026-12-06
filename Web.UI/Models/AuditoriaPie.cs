namespace Web.UI.Models
{
    /// <summary>
    /// Modelo del parcial _Auditoria: el recurso de api/Auditoria (p. ej. "almacenes") y la clave primaria del registro
    /// abierto. Úsalo solo al editar o consultar, nunca al crear.
    /// </summary>
    public record AuditoriaPie(string Recurso, string Id);
}
