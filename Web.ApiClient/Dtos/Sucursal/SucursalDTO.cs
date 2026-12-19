namespace Web.ApiClient.Dtos.Sucursal
{
    public class SucursalDTO
    {
        public string Codigo { get; set; } = null!;
        public string Nombre { get; set; } = null!;
        public string Activa { get; set; } = "S";
        public string? Calle { get; set; }
        public string? CodigoPostal { get; set; }
        public string? Pais { get; set; }
        public string? Departamento { get; set; }
        public string? Municipio { get; set; }
        public string? Telefono { get; set; }
    }
}
