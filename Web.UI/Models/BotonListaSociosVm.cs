namespace Web.UI.Models
{
    /// <summary>Datos del botón «Lista de socios de negocio» (parcial _BotonListaSocios).</summary>
    /// <param name="Controlador">Nombre del controlador del documento cuyo BuscarSocios alimenta la lista (p. ej. "Facturas").</param>
    /// <param name="Tipo">Tipo de socio de la lista y del botón «Nuevo»: "C" cliente (ventas) o "P" proveedor (compras).</param>
    public record BotonListaSociosVm(string Controlador, string Tipo);
}
