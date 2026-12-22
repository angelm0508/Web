using Microsoft.Extensions.Caching.Memory;
using Web.ApiClient.Clientes;
using Web.ApiClient.Dtos.Licencia;

namespace Web.UI.Services
{
    /// <summary>
    /// Mismo patrón que <see cref="MarcaEmpresaServicio"/>: servicio scoped (depende de un cliente tipado de HttpClient) y caché
    /// compartida en IMemoryCache; una sola consulta a la vez; si la API no contesta en 2,5 s se sigue sin aviso.
    /// </summary>
    public class LicenciaAvisoServicio : ILicenciaAviso
    {
        private const string Clave = "licencia:estado";
        private static readonly TimeSpan Vigencia = TimeSpan.FromMinutes(1);
        private static readonly TimeSpan VigenciaFallo = TimeSpan.FromSeconds(30);
        private static readonly TimeSpan LimiteEspera = TimeSpan.FromSeconds(2.5);
        private static readonly SemaphoreSlim Bloqueo = new(1, 1);

        private readonly ILicenciaApiClient _licencia;
        private readonly IMemoryCache _cache;

        public LicenciaAvisoServicio(ILicenciaApiClient licencia, IMemoryCache cache)
        {
            _licencia = licencia;
            _cache = cache;
        }

        public async Task<LicenciaEstadoDTO?> ObtenerAsync()
        {
            if (_cache.TryGetValue(Clave, out EstadoEnCache? enCache) && enCache is not null)
                return enCache.Estado;

            await Bloqueo.WaitAsync();
            try
            {
                if (_cache.TryGetValue(Clave, out enCache) && enCache is not null)
                    return enCache.Estado;

                var respuesta = await ConLimiteAsync(() => _licencia.ObtenerAsync());
                if (respuesta is { Resultado: true, Dato: { } dato })
                {
                    _cache.Set(Clave, new EstadoEnCache(dato), Vigencia);
                    return dato;
                }

                _cache.Set(Clave, new EstadoEnCache(null), VigenciaFallo);
                return null;
            }
            finally
            {
                Bloqueo.Release();
            }
        }

        public void Invalidar() => _cache.Remove(Clave);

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

        // IMemoryCache guarda objetos: este envoltorio permite recordar también «no se pudo leer».
        private sealed record EstadoEnCache(LicenciaEstadoDTO? Estado);
    }
}
