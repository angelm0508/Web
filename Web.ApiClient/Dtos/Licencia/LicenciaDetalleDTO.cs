namespace Web.ApiClient.Dtos.Licencia
{
    public class LicenciaDetalleDTO : LicenciaEstadoDTO
    {
        public bool TieneClave { get; set; }
        public string? ClaveEnmascarada { get; set; }
        public DateTime? UltimaSincronizacion { get; set; }
        public string? UltimoError { get; set; }
        public bool SincronizacionConfigurada { get; set; }
        public int UsuariosActivos { get; set; }
        public int SucursalesActivas { get; set; }
    }
}
