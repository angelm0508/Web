namespace Web.ApiClient.Dtos.Licencia
{
    public class LicenciaEstadoDTO
    {
        /// <summary>vigente, gracia, prueba, vencida o invalida.</summary>
        public string Estado { get; set; } = string.Empty;
        public int DiasRestantes { get; set; }
        public string? Cliente { get; set; }
        public string? Plan { get; set; }
        public DateTime? Vence { get; set; }
        public int GraciaDias { get; set; }
        /// <summary>0 = sin límite.</summary>
        public int MaxUsuarios { get; set; }
        /// <summary>0 = sin límite.</summary>
        public int MaxSucursales { get; set; }
        public List<string> Modulos { get; set; } = new();
        public bool TodosLosModulos { get; set; }
        public string? Motivo { get; set; }
    }
}
