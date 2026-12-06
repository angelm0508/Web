namespace Web.ApiClient.Dtos.DocumentoEmpleado
{
    /// <summary>Empleado que queda en un documento abierto; nulo o vacío lo quita. Siempre se envía la propiedad (aunque sea nula): un cuerpo vacío lo rechaza la API con 400.</summary>
    public class AsignarEmpleadoDTO
    {
        public string? CodigoEmpleado { get; set; }
    }
}
