namespace Web.UI.Authorization
{
    /// <summary>
    /// Acciones disponibles mientras la sesión tenga CambiarPassword=S (ver CambioPasswordObligatorioFilter).
    /// También marca los datos públicos de marca (logo de la empresa) y la página de error.
    /// </summary>
    [AttributeUsage(AttributeTargets.Class | AttributeTargets.Method)]
    public class PermiteCambioPasswordAttribute : Attribute
    {
    }
}
