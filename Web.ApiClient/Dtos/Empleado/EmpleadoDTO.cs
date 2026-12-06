namespace Web.ApiClient.Dtos.Empleado
{
    public class EmpleadoDTO
    {
        public string Codigo { get; set; } = null!;
        public string NombreCompleto { get; set; } = null!;
        public string Nombre { get; set; } = null!;
        public string? SegundoNombre { get; set; }
        public string Apellido { get; set; } = null!;
        public string Activo { get; set; } = "S";
        public string? Puesto { get; set; }
        public int? EntryDepartamento { get; set; }
        public string? TelefonoOficina { get; set; }
        public string? TelefonoMovil { get; set; }
        public string? TelefonoCasa { get; set; }
        public string? Correo { get; set; }
        public string? TrabajoCalle { get; set; }
        public string? TrabajoZona { get; set; }
        public string? TrabajoCodigoPostal { get; set; }
        public string? TrabajoCodPais { get; set; }
        public string? TrabajoCodDepartamento { get; set; }
        public string? TrabajoCodMunicipio { get; set; }
        public string? CasaCalle { get; set; }
        public string? CasaZona { get; set; }
        public string? CasaCodigoPostal { get; set; }
        public string? CasaCodPais { get; set; }
        public string? CasaCodDepartamento { get; set; }
        public string? CasaCodMunicipio { get; set; }
        /// <summary>Solo la fecha (columna DATE).</summary>
        public DateTime? FechaInicio { get; set; }
        public string? Estado { get; set; }
        public int? UsuarioId { get; set; }
        public string? Comentarios { get; set; }
        public string? NombreDepartamento { get; set; }
        public string? CodigoUsuario { get; set; }
    }
}
