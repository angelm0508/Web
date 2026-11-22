namespace Web.UI.Services
{
    /// <summary>
    /// Nombre y logo de la empresa para el login y el menú (con respaldo si la API no responde o la empresa no está configurada).
    /// Implementación: <see cref="MarcaEmpresaServicio"/> (caché de 5 minutos en IMemoryCache).
    /// </summary>
    public interface IMarcaEmpresa
    {
        Task<MarcaEmpresa> ObtenerAsync();

        /// <summary>Logo guardado en memoria (bytes, tipo de contenido y ETag de la API); null si la empresa no tiene logo o la API no responde.</summary>
        Task<(byte[] Contenido, string ContentType, string? ETag)?> ObtenerLogoAsync();

        /// <summary>Descarta lo guardado en memoria para que la próxima lectura vuelva a consultar la API.</summary>
        void Invalidar();
    }

    public record MarcaEmpresa(string Nombre, bool TieneLogo);
}
