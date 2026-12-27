namespace Web.ApiClient.Dtos.Empresa
{
    /// <summary>Datos de texto de la empresa que se guardan (el logo va por su propio endpoint). Refleja <c>EmpresaGuardarDTO</c> de la API.</summary>
    public class EmpresaGuardarDTO
    {
        public string? RazonSocial { get; set; }
        public string? NombreComercial { get; set; }
        public string? Nit { get; set; }
        public string? Calle { get; set; }
        public string? Zona { get; set; }
        public string? CodigoPostal { get; set; }
        public string? CodPais { get; set; }
        public string? CodDepartamento { get; set; }
        public string? CodMunicipio { get; set; }
        public string? Telefono1 { get; set; }
        public string? Telefono2 { get; set; }
        public string? Correo { get; set; }
        public string? SitioWeb { get; set; }
        public string? Gerente { get; set; }
        /// <summary>Nulo conserva el valor guardado.</summary>
        public int? DiasAvisoVencimiento { get; set; }
    }
}
