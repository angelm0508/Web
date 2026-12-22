namespace Web.ApiClient.Autenticacion
{
    public static class AuthConstants
    {
        public const string EsquemaCookie = "WebCookieAuth";
        public const string ClaimJwtToken = "JwtToken";
        public const string ClaimCambiarPassword = "CambiarPassword";
        /// <summary>Claim con los códigos de módulo (separados por coma) que el plan de la licencia no incluye.</summary>
        public const string ClaimModulosBloqueados = "LicenciaModulosBloqueados";
        public const string CabeceraLicenciaCodigo = "X-Licencia-Codigo";
        public const string CodigoLicenciaVencida = "LICENCIA_VENCIDA";
        /// <summary>Clave de HttpContext.Items: alguna llamada a la API recibió «licencia vencida» durante esta petición.</summary>
        public const string ItemLicenciaVencida = "LicenciaVencida";
    }
}
