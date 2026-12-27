namespace Web.ApiClient.Dtos.Empresa
{
    /// <summary>Datos de la empresa sin los bytes del logo. Refleja <c>EmpresaDTO</c> de la API. Sin configurar: propiedades nulas y <c>TieneLogo</c> falso.</summary>
    public class EmpresaDTO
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
        public bool TieneLogo { get; set; }
        public DateTime? FechaActualizacion { get; set; }
        public string? UsuarioActualizacion { get; set; }
        public int DiasAvisoVencimiento { get; set; } = 30;
    }
}
