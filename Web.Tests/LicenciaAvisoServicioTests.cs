using Microsoft.Extensions.Caching.Memory;
using Web.ApiClient.Clientes;
using Web.ApiClient.Dtos;
using Web.ApiClient.Dtos.Licencia;
using Web.UI.Services;
using Xunit;

namespace Web.Tests
{
    public class LicenciaAvisoServicioTests
    {
        private sealed class ClienteFalso : ILicenciaApiClient
        {
            public int Llamadas { get; private set; }
            public Respuesta<LicenciaEstadoDTO> Respuesta { get; set; } = new() { Resultado = true, Dato = new LicenciaEstadoDTO { Estado = "gracia", DiasRestantes = 4 } };

            public Task<Respuesta<LicenciaEstadoDTO>> ObtenerAsync()
            {
                Llamadas++;
                return Task.FromResult(Respuesta);
            }

            public Task<Respuesta<LicenciaDetalleDTO>> ObtenerDetalleAsync() => throw new NotSupportedException();
            public Task<Respuesta<bool>> GuardarClaveAsync(string clave) => throw new NotSupportedException();
            public Task<Respuesta<bool>> GuardarArchivoAsync(string texto) => throw new NotSupportedException();
            public Task<Respuesta<bool>> SincronizarAsync() => throw new NotSupportedException();
        }

        private readonly ClienteFalso _cliente = new();
        private readonly MemoryCache _cache = new(new MemoryCacheOptions());

        private LicenciaAvisoServicio Servicio() => new(_cliente, _cache);

        [Fact]
        public async Task LaSegundaConsulta_SaleDeLaCache()
        {
            var primera = await Servicio().ObtenerAsync();
            var segunda = await Servicio().ObtenerAsync();

            Assert.Equal("gracia", primera!.Estado);
            Assert.Same(primera, segunda);
            Assert.Equal(1, _cliente.Llamadas);
        }

        [Fact]
        public async Task Invalidar_ObligaAConsultarDeNuevo()
        {
            var servicio = Servicio();
            await servicio.ObtenerAsync();

            servicio.Invalidar();
            await servicio.ObtenerAsync();

            Assert.Equal(2, _cliente.Llamadas);
        }

        [Fact]
        public async Task SiLaApiFalla_DevuelveNullYRecuerdaElFalloUnRato()
        {
            _cliente.Respuesta = new Respuesta<LicenciaEstadoDTO> { Resultado = false, Mensaje = "sin conexión" };
            var servicio = Servicio();

            Assert.Null(await servicio.ObtenerAsync());
            Assert.Null(await servicio.ObtenerAsync());

            Assert.Equal(1, _cliente.Llamadas);
        }

        [Fact]
        public async Task DespuesDeInvalidar_SeRecuperaDeUnFallo()
        {
            _cliente.Respuesta = new Respuesta<LicenciaEstadoDTO> { Resultado = false };
            var servicio = Servicio();
            Assert.Null(await servicio.ObtenerAsync());

            _cliente.Respuesta = new Respuesta<LicenciaEstadoDTO> { Resultado = true, Dato = new LicenciaEstadoDTO { Estado = "vigente" } };
            servicio.Invalidar();

            Assert.Equal("vigente", (await servicio.ObtenerAsync())!.Estado);
        }
    }
}
