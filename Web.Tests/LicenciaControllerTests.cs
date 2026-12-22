using System.Reflection;
using System.Security.Claims;
using System.Text;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;
using Web.ApiClient.Clientes;
using Web.ApiClient.Dtos;
using Web.ApiClient.Dtos.Licencia;
using Web.UI.Authorization;
using Web.UI.Controllers;
using Web.UI.Models;
using Web.UI.Services;
using Xunit;

namespace Web.Tests
{
    public class LicenciaControllerTests
    {
        private sealed class ClienteFalso : ILicenciaApiClient
        {
            public Respuesta<LicenciaEstadoDTO> Estado { get; set; } = new() { Resultado = true, Dato = new LicenciaEstadoDTO { Estado = "prueba", DiasRestantes = 9 } };
            public Respuesta<LicenciaDetalleDTO> Detalle { get; set; } = new() { Resultado = true, Dato = new LicenciaDetalleDTO { Estado = "vigente", TieneClave = true } };
            public Respuesta<bool> Resultado { get; set; } = new() { Resultado = true, Dato = true, Mensaje = "Listo." };
            public string? ClaveEnviada { get; private set; }
            public string? TextoEnviado { get; private set; }
            public int Sincronizaciones { get; private set; }
            public int DetalleSolicitado { get; private set; }

            public Task<Respuesta<LicenciaEstadoDTO>> ObtenerAsync() => Task.FromResult(Estado);
            public Task<Respuesta<LicenciaDetalleDTO>> ObtenerDetalleAsync() { DetalleSolicitado++; return Task.FromResult(Detalle); }
            public Task<Respuesta<bool>> GuardarClaveAsync(string clave) { ClaveEnviada = clave; return Task.FromResult(Resultado); }
            public Task<Respuesta<bool>> GuardarArchivoAsync(string texto) { TextoEnviado = texto; return Task.FromResult(Resultado); }
            public Task<Respuesta<bool>> SincronizarAsync() { Sincronizaciones++; return Task.FromResult(Resultado); }
        }

        private sealed class AvisoFalso : ILicenciaAviso
        {
            public int Invalidaciones { get; private set; }
            public Task<LicenciaEstadoDTO?> ObtenerAsync() => Task.FromResult<LicenciaEstadoDTO?>(null);
            public void Invalidar() => Invalidaciones++;
        }

        private readonly ClienteFalso _cliente = new();
        private readonly AvisoFalso _aviso = new();

        private LicenciaController Controlador(params string[] permisos)
        {
            var claims = new List<Claim> { new(ClaimTypes.Name, "u") };
            claims.AddRange(permisos.Select(p => new Claim("perm", p)));
            return new LicenciaController(_cliente, _aviso)
            {
                ControllerContext = new ControllerContext
                {
                    HttpContext = new DefaultHttpContext { User = new ClaimsPrincipal(new ClaimsIdentity(claims, "Test")) }
                }
            };
        }

        private static Respuesta<bool> Cuerpo(IActionResult resultado) => Assert.IsType<Respuesta<bool>>(Assert.IsType<JsonResult>(resultado).Value);

        [Theory]
        [InlineData("GuardarClave")]
        [InlineData("GuardarArchivo")]
        [InlineData("Sincronizar")]
        public void LasAccionesQueEscriben_PidenActualizarYAntiforgery(string metodo)
        {
            var m = typeof(LicenciaController).GetMethod(metodo)!;

            Assert.NotNull(m.GetCustomAttribute<HttpPostAttribute>());
            Assert.NotNull(m.GetCustomAttribute<ValidateAntiForgeryTokenAttribute>());
            Assert.NotNull(m.GetCustomAttribute<RequierePermisoAttribute>());
        }

        [Fact]
        public async Task Index_ConPermisoDeVer_CargaElDetalle()
        {
            var r = await Controlador("Licencia:V").Index();

            var modelo = Assert.IsType<LicenciaPantalla>(Assert.IsType<ViewResult>(r).Model);
            Assert.True(modelo.PuedeVer);
            Assert.False(modelo.PuedeEditar);
            Assert.NotNull(modelo.Detalle);
            Assert.Equal("vigente", modelo.Resumen!.Estado);
            Assert.Equal(1, _cliente.DetalleSolicitado);
        }

        [Fact]
        public async Task Index_ConPermisoDeActualizar_PermiteEditar()
        {
            var r = await Controlador("Licencia:VU").Index();

            Assert.True(Assert.IsType<LicenciaPantalla>(Assert.IsType<ViewResult>(r).Model).PuedeEditar);
        }

        [Fact]
        public async Task Index_SinPermiso_SoloMuestraElEstadoResumido()
        {
            var r = await Controlador().Index();

            var modelo = Assert.IsType<LicenciaPantalla>(Assert.IsType<ViewResult>(r).Model);
            Assert.False(modelo.PuedeVer);
            Assert.False(modelo.PuedeEditar);
            Assert.Null(modelo.Detalle);
            Assert.Equal("prueba", modelo.Resumen!.Estado);
            Assert.Equal(0, _cliente.DetalleSolicitado);
        }

        [Fact]
        public async Task Index_SiLaApiFalla_MuestraElError()
        {
            _cliente.Detalle = new Respuesta<LicenciaDetalleDTO> { Resultado = false, Mensaje = "sin conexión" };

            var r = await Controlador("Licencia:VU").Index();

            var modelo = Assert.IsType<LicenciaPantalla>(Assert.IsType<ViewResult>(r).Model);
            Assert.Equal("sin conexión", modelo.Error);
            Assert.Null(modelo.Resumen);
            Assert.False(modelo.PuedeEditar);
        }

        [Fact]
        public async Task GuardarClave_EnviaLaClaveEInvalidaElAviso()
        {
            var r = await Controlador("Licencia:VU").GuardarClave(new LicenciaClaveGuardarDTO { Clave = " GESC-TEST-TEST-TEST-TEST " });

            Assert.True(Cuerpo(r).Resultado);
            Assert.Equal("GESC-TEST-TEST-TEST-TEST", _cliente.ClaveEnviada);
            Assert.Equal(1, _aviso.Invalidaciones);
        }

        [Fact]
        public async Task GuardarClave_SinClave_NoLlamaALaApi()
        {
            var r = await Controlador("Licencia:VU").GuardarClave(new LicenciaClaveGuardarDTO { Clave = "  " });

            Assert.False(Cuerpo(r).Resultado);
            Assert.Equal("La clave de instalación es obligatoria.", Cuerpo(r).Mensaje);
            Assert.Null(_cliente.ClaveEnviada);
        }

        [Fact]
        public async Task GuardarClave_SiLaApiRechaza_NoInvalidaElAviso()
        {
            _cliente.Resultado = new Respuesta<bool> { Resultado = false, Mensaje = "formato" };

            var r = await Controlador("Licencia:VU").GuardarClave(new LicenciaClaveGuardarDTO { Clave = "x" });

            Assert.False(Cuerpo(r).Resultado);
            Assert.Equal(0, _aviso.Invalidaciones);
        }

        [Fact]
        public async Task GuardarArchivo_ConTextoPegado_LoEnviaRecortado()
        {
            var r = await Controlador("Licencia:VU").GuardarArchivo(null, "  abc.def \r\n");

            Assert.True(Cuerpo(r).Resultado);
            Assert.Equal("abc.def", _cliente.TextoEnviado);
            Assert.Equal(1, _aviso.Invalidaciones);
        }

        [Fact]
        public async Task GuardarArchivo_ConArchivoLic_LeeSuContenido()
        {
            var bytes = Encoding.UTF8.GetBytes("abc.def\r\n");
            using var flujo = new MemoryStream(bytes);
            var archivo = new FormFile(flujo, 0, bytes.Length, "archivo", "licencia.lic");

            await Controlador("Licencia:VU").GuardarArchivo(archivo, null);

            Assert.Equal("abc.def", _cliente.TextoEnviado);
        }

        [Fact]
        public async Task GuardarArchivo_SinNada_PideLaLicencia()
        {
            var r = await Controlador("Licencia:VU").GuardarArchivo(null, null);

            Assert.Equal("Pega la licencia o selecciona un archivo .lic.", Cuerpo(r).Mensaje);
            Assert.Null(_cliente.TextoEnviado);
        }

        [Fact]
        public async Task GuardarArchivo_DemasiadoGrande_SeRechazaAntesDeLlamarALaApi()
        {
            using var flujo = new MemoryStream(new byte[65 * 1024]);
            var archivo = new FormFile(flujo, 0, flujo.Length, "archivo", "licencia.lic");

            var r = await Controlador("Licencia:VU").GuardarArchivo(archivo, null);

            Assert.Equal("El archivo es demasiado grande para ser una licencia.", Cuerpo(r).Mensaje);
            Assert.Null(_cliente.TextoEnviado);
        }

        [Fact]
        public async Task Sincronizar_LlamaALaApiEInvalidaElAvisoSoloSiTuvoExito()
        {
            var ok = await Controlador("Licencia:VU").Sincronizar();
            Assert.True(Cuerpo(ok).Resultado);
            Assert.Equal(1, _aviso.Invalidaciones);

            _cliente.Resultado = new Respuesta<bool> { Resultado = false, Mensaje = "No se pudo conectar con el servidor de licencias." };
            var mal = await Controlador("Licencia:VU").Sincronizar();
            Assert.False(Cuerpo(mal).Resultado);
            Assert.Equal(1, _aviso.Invalidaciones);
            Assert.Equal(2, _cliente.Sincronizaciones);
        }
    }
}
