namespace Web.ApiClient.Dtos.Empresa
{
    /// <summary>Lo único que la API expone sin autenticar: nombre para documentos y si hay logo. Refleja <c>EmpresaPublicaDTO</c>.</summary>
    public class EmpresaPublicaDTO
    {
        public string Nombre { get; set; } = string.Empty;
        public bool TieneLogo { get; set; }
    }
}
