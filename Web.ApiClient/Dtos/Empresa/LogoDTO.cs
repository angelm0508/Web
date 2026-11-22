namespace Web.ApiClient.Dtos.Empresa
{
    /// <summary>Imagen del logo tal como la sirve <c>GET api/Empresa/Logo</c> (bytes, tipo y ETag de la respuesta HTTP).</summary>
    public class LogoDTO
    {
        public byte[] Contenido { get; set; } = Array.Empty<byte>();
        public string ContentType { get; set; } = string.Empty;
        public string? ETag { get; set; }
    }
}
