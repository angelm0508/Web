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
        // El menú y el login esperan por esta consulta en cada página: si la API no contesta pronto se sigue con el respaldo
        // (el HttpClient tipado tiene 100 s de plazo porque también sube el logo, así que el límite se pone aquí).
        private static readonly TimeSpan LimiteEspera = TimeSpan.FromSeconds(2.5);

        // Una sola consulta a la API a la vez por dato: las demás peticiones esperan el resultado ya guardado en caché
        // en vez de esperar cada una a la API. Estáticos porque el servicio es scoped y la caché es compartida.
        private static readonly SemaphoreSlim BloqueoMarca = new(1, 1);
        private static readonly SemaphoreSlim BloqueoLogo = new(1, 1);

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

            await BloqueoMarca.WaitAsync();
            try
            {
                // Quien esperaba el bloqueo encuentra aquí lo que dejó el que consultó primero.
                if (_cache.TryGetValue(ClaveMarca, out enCache) && enCache is not null)
                    return enCache;

                MarcaEmpresa marca;
                TimeSpan vigencia;

                var respuesta = await ConLimiteAsync(() => _empresa.ObtenerPublicaAsync());
                if (respuesta is { Resultado: true, Dato: { } dato } && !string.IsNullOrWhiteSpace(dato.Nombre))
                {
                    marca = new MarcaEmpresa(dato.Nombre.Trim(), dato.TieneLogo);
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
            finally
            {
                BloqueoMarca.Release();
            }
        }

        public async Task<(byte[] Contenido, string ContentType, string? ETag)?> ObtenerLogoAsync()
        {
            if (_cache.TryGetValue(ClaveLogo, out LogoEnCache? enCache) && enCache is not null)
                return enCache.Logo;

            await BloqueoLogo.WaitAsync();
            try
            {
                if (_cache.TryGetValue(ClaveLogo, out enCache) && enCache is not null)
                    return enCache.Logo;

                var respuesta = await ConLimiteAsync(() => _empresa.ObtenerLogoAsync());
                if (respuesta is { Resultado: true, Dato: { } dato } && dato.Contenido.Length > 0)
                {
                    var logo = (dato.Contenido, dato.ContentType, dato.ETag);
                    _cache.Set(ClaveLogo, new LogoEnCache(logo), Vigencia);
                    return logo;
                }

                // Sin logo, error de la API o tiempo agotado: se recuerda un rato (también el "no hay") para no golpear la API en cada imagen.
                _cache.Set(ClaveLogo, new LogoEnCache(null), VigenciaFallo);
                return null;
            }
            finally
            {
                BloqueoLogo.Release();
            }
        }

        /// <summary>
        /// Espera la llamada a la API como máximo <see cref="LimiteEspera"/>. Devuelve null si se agota el tiempo o si falla
        /// (el llamador usa el respaldo). La llamada abandonada sigue su curso, pero su excepción se observa para que no quede sin observar.
        /// </summary>
        private static async Task<T?> ConLimiteAsync<T>(Func<Task<T>> llamar) where T : class
        {
            try
            {
                var llamada = llamar();
                using var cancelarEspera = new CancellationTokenSource();
                var espera = Task.Delay(LimiteEspera, cancelarEspera.Token);

                if (await Task.WhenAny(llamada, espera) == llamada)
                {
                    cancelarEspera.Cancel();
                    return await llamada;
                }

                _ = llamada.ContinueWith(t => { _ = t.Exception; }, TaskContinuationOptions.OnlyOnFaulted);
                return null;
            }
            catch (Exception)
            {
                return null;
            }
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
