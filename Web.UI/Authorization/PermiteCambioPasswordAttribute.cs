namespace Web.UI.Authorization
{
    /// <summary>Acciones disponibles mientras la sesión tenga CambiarPassword=S (ver CambioPasswordObligatorioFilter).</summary>
    [AttributeUsage(AttributeTargets.Class | AttributeTargets.Method)]
    public class PermiteCambioPasswordAttribute : Attribute
    {
    }
}
