using Microsoft.Extensions.Caching.Memory;
using Web.ApiClient.Clientes;

namespace Web.UI.Services
{
    /// <summary>
    /// Implementación de <see cref="IMarcaEmpresa"/>. Se registra como SCOPED porque depende de <see cref="IEmpresaApiClient"/>,
    /// un cliente tipado de HttpClient (transitorio): inyectarlo en un singleton lo dejaría capturado para siempre. Lo que se
    /// comparte entre peticiones vive en <see cref="IMemoryCache"/> (singleton), no en este objeto.
    /// </summary>
    public class MarcaEmpresaServicio : IMarcaEmpresa
    {
        public const string NombreRespaldo = "Sistema de Gestión";

        private const string ClaveMarca = "marca-empresa:nombre";
        private const string ClaveLogo = "marca-empresa:logo";

        private static readonly TimeSpan Vigencia = TimeSpan.FromMinutes(5);
        // Si la API falla (o la empresa no está configurada) se reintenta pronto en vez de quedarse 5 minutos con el respaldo.
        private static readonly TimeSpan VigenciaFallo = TimeSpan.FromSeconds(30);

        private readonly IEmpresaApiClient _empresa;
        private readonly IMemoryCache _cache;

        public MarcaEmpresaServicio(IEmpresaApiClient empresa, IMemoryCache cache)
        {
            _empresa = empresa;
            _cache = cache;
        }

        public async Task<MarcaEmpresa> ObtenerAsync()
        {
            if (_cache.TryGetValue(ClaveMarca, out MarcaEmpresa? enCache) && enCache is not null)
                return enCache;

            MarcaEmpresa marca;
            TimeSpan vigencia;

            var respuesta = await _empresa.ObtenerPublicaAsync();
            if (respuesta.Resultado && respuesta.Dato is not null && !string.IsNullOrWhiteSpace(respuesta.Dato.Nombre))
            {
                marca = new MarcaEmpresa(respuesta.Dato.Nombre.Trim(), respuesta.Dato.TieneLogo);
                vigencia = Vigencia;
            }
            else
            {
                marca = new MarcaEmpresa(NombreRespaldo, false);
                vigencia = VigenciaFallo;
            }

            _cache.Set(ClaveMarca, marca, vigencia);
            return marca;
        }

        public async Task<(byte[] Contenido, string ContentType, string? ETag)?> ObtenerLogoAsync()
        {
            if (_cache.TryGetValue(ClaveLogo, out LogoEnCache? enCache) && enCache is not null)
                return enCache.Logo;

            var respuesta = await _empresa.ObtenerLogoAsync();
            if (respuesta.Resultado && respuesta.Dato is not null && respuesta.Dato.Contenido.Length > 0)
            {
                var logo = (respuesta.Dato.Contenido, respuesta.Dato.ContentType, respuesta.Dato.ETag);
                _cache.Set(ClaveLogo, new LogoEnCache(logo), Vigencia);
                return logo;
            }

            // Sin logo o error de la API: se recuerda un rato (también el "no hay") para no golpear la API en cada imagen.
            _cache.Set(ClaveLogo, new LogoEnCache(null), VigenciaFallo);
            return null;
        }

        public void Invalidar()
        {
            _cache.Remove(ClaveMarca);
            _cache.Remove(ClaveLogo);
        }

        // IMemoryCache guarda objetos: este envoltorio permite recordar también la ausencia de logo.
        private sealed record LogoEnCache((byte[] Contenido, string ContentType, string? ETag)? Logo);
    }
}
