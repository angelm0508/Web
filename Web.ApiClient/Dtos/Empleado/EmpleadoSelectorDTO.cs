namespace Web.ApiClient.Dtos.Empleado
{
    /// <summary>Lo único que ve quien elige un empleado en un documento: código y nombre completo.</summary>
    public class EmpleadoSelectorDTO
    {
        public string Codigo { get; set; } = null!;
        public string NombreCompleto { get; set; } = null!;
    }
}
