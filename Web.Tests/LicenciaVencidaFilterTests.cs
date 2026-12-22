using System.Security.Claims;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Mvc.Abstractions;
using Microsoft.AspNetCore.Mvc.Filters;
using Microsoft.AspNetCore.Routing;
using Web.ApiClient.Autenticacion;
using Web.ApiClient.Dtos.Licencia;
using Web.UI.Authorization;
using Web.UI.Services;
using Xunit;

namespace Web.Tests
{
    public class LicenciaVencidaFilterTests
    {
        private sealed class AvisoFalso : ILicenciaAviso
        {
            public LicenciaEstadoDTO? Estado { get; set; }
            public int Llamadas { get; private set; }
            public Task<LicenciaEstadoDTO?> ObtenerAsync() { Llamadas++; return Task.FromResult(Estado); }
            public int Invalidaciones { get; private set; }
            public void Invalidar() => Invalidaciones++;
        }

        private readonly AvisoFalso _aviso = new();
        private bool _accionEjecutada;

        private async Task<(ActionExecutingContext Contexto, ActionExecutedContext? Ejecutado)> Ejecutar(
            string controlador = "Articulos", string metodo = "GET", bool autenticado = true, bool script = false,
            bool bandera = false, IActionResult? resultadoDeLaAccion = null, string accion = "Index")
        {
            var http = new DefaultHttpContext();
            http.Request.Method = metodo;
            if (script)
                http.Request.Headers["X-Requested-With"] = "XMLHttpRequest";
            http.User = new ClaimsPrincipal(autenticado ? new ClaimsIdentity(new[] { new Claim(ClaimTypes.Name, "u") }, "Test") : new ClaimsIdentity());
            if (bandera)
                http.Items[AuthConstants.ItemLicenciaVencida] = true;

            var ruta = new RouteData();
            ruta.Values["controller"] = controlador;
            ruta.Values["action"] = accion;
            var accionCtx = new ActionContext(http, ruta, new ActionDescriptor());
            var contexto = new ActionExecutingContext(accionCtx, new List<IFilterMetadata>(), new Dictionary<string, object?>(), new object());

            ActionExecutedContext? ejecutado = null;
            await new LicenciaVencidaFilter(_aviso).OnActionExecutionAsync(contexto, () =>
            {
                _accionEjecutada = true;
                ejecutado = new ActionExecutedContext(accionCtx, new List<IFilterMetadata>(), new object()) { Result = resultadoDeLaAccion };
                return Task.FromResult(ejecutado);
            });
            return (contexto, ejecutado);
        }

        private static void AssertRedirigeALicencia(IActionResult? resultado)
        {
            var r = Assert.IsType<RedirectToActionResult>(resultado);
            Assert.Equal("Index", r.ActionName);
            Assert.Equal("Licencia", r.ControllerName);
        }

        [Theory]
        [InlineData("vencida")]
        [InlineData("invalida")]
        public async Task ConLaLicenciaVencida_UnaPaginaRedirigeSinEjecutarLaAccion(string estado)
        {
            _aviso.Estado = new LicenciaEstadoDTO { Estado = estado };

            var (contexto, _) = await Ejecutar();

            AssertRedirigeALicencia(contexto.Result);
            Assert.False(_accionEjecutada);
        }

        // UseExceptionHandler("/Home/Error"): con la licencia vencida un error no controlado no debe redirigir a Licencia
        // (si esa pantalla fallara habria un bucle de redirecciones); la pagina de error se muestra tal cual.
        [Theory]
        [InlineData("Home", "Error")]
        [InlineData("home", "error")]
        public async Task LaPaginaDeError_NoSeRedirige(string controlador, string accion)
        {
            _aviso.Estado = new LicenciaEstadoDTO { Estado = "vencida" };

            var (contexto, _) = await Ejecutar(controlador, accion: accion);

            Assert.Null(contexto.Result);
            Assert.True(_accionEjecutada);
            Assert.Equal(0, _aviso.Llamadas);
        }

        [Fact]
        public async Task OtrasAccionesDeHome_SiSeRedirigen()
        {
            _aviso.Estado = new LicenciaEstadoDTO { Estado = "vencida" };

            var (contexto, _) = await Ejecutar("Home", accion: "Index");

            AssertRedirigeALicencia(contexto.Result);
            Assert.False(_accionEjecutada);
        }

        [Theory]
        [InlineData("Licencia")]
        [InlineData("Cuenta")]
        [InlineData("Marca")]
        public async Task LosControladoresExentos_NoSeRedirigen(string controlador)
        {
            _aviso.Estado = new LicenciaEstadoDTO { Estado = "vencida" };

            var (contexto, _) = await Ejecutar(controlador);

            Assert.Null(contexto.Result);
            Assert.True(_accionEjecutada);
            Assert.Equal(0, _aviso.Llamadas);
        }

        [Fact]
        public async Task UnPost_NoSeRedirigeAntesDeEjecutar()
        {
            _aviso.Estado = new LicenciaEstadoDTO { Estado = "vencida" };

            var (contexto, _) = await Ejecutar(metodo: "POST");

            Assert.Null(contexto.Result);
            Assert.True(_accionEjecutada);
        }

        [Fact]
        public async Task UnaPeticionDeScript_NoSeRedirige()
        {
            _aviso.Estado = new LicenciaEstadoDTO { Estado = "vencida" };

            var (contexto, _) = await Ejecutar(script: true, resultadoDeLaAccion: new JsonResult(new { resultado = false }), bandera: true);

            Assert.Null(contexto.Result);
            Assert.True(_accionEjecutada);
        }

        [Fact]
        public async Task SinSesion_NoConsultaNada()
        {
            _aviso.Estado = new LicenciaEstadoDTO { Estado = "vencida" };

            var (contexto, _) = await Ejecutar(autenticado: false);

            Assert.Null(contexto.Result);
            Assert.True(_accionEjecutada);
            Assert.Equal(0, _aviso.Llamadas);
        }

        [Theory]
        [InlineData("vigente")]
        [InlineData("gracia")]
        [InlineData("prueba")]
        public async Task ConLicenciaVigenteGraciaOPrueba_SigueNormal(string estado)
        {
            _aviso.Estado = new LicenciaEstadoDTO { Estado = estado };
            var vista = new ViewResult();

            var (contexto, ejecutado) = await Ejecutar(resultadoDeLaAccion: vista);

            Assert.Null(contexto.Result);
            Assert.Same(vista, ejecutado!.Result);
        }

        [Fact]
        public async Task SiNoSePuedeLeerElEstado_SigueNormal()
        {
            _aviso.Estado = null;

            var (contexto, _) = await Ejecutar();

            Assert.Null(contexto.Result);
            Assert.True(_accionEjecutada);
        }

        [Fact]
        public async Task SiUnaLlamadaRecibioLicenciaVencida_LaVistaSeReemplazaPorLaRedireccion()
        {
            _aviso.Estado = new LicenciaEstadoDTO { Estado = "vigente" };

            var (_, ejecutado) = await Ejecutar(bandera: true, resultadoDeLaAccion: new ViewResult());

            AssertRedirigeALicencia(ejecutado!.Result);
        }

        [Fact]
        public async Task SiUnaLlamadaRecibioLicenciaVencida_InvalidaLaCacheDelAviso()
        {
            _aviso.Estado = new LicenciaEstadoDTO { Estado = "vigente" };

            await Ejecutar(bandera: true, resultadoDeLaAccion: new ViewResult());

            Assert.Equal(1, _aviso.Invalidaciones);
        }

        [Fact]
        public async Task SiUnaPeticionDeScriptRecibioLicenciaVencida_TambienInvalidaLaCache()
        {
            _aviso.Estado = new LicenciaEstadoDTO { Estado = "vigente" };

            await Ejecutar(script: true, bandera: true, resultadoDeLaAccion: new JsonResult(new { resultado = false }));

            Assert.Equal(1, _aviso.Invalidaciones);
        }

        [Fact]
        public async Task SiNingunaLlamadaRecibioLicenciaVencida_NoInvalidaLaCache()
        {
            _aviso.Estado = new LicenciaEstadoDTO { Estado = "vigente" };

            await Ejecutar(resultadoDeLaAccion: new ViewResult());

            Assert.Equal(0, _aviso.Invalidaciones);
        }

        [Fact]
        public async Task EnUnControladorExento_NoInvalidaLaCacheAunqueHayaBandera()
        {
            _aviso.Estado = new LicenciaEstadoDTO { Estado = "vencida" };

            await Ejecutar("Licencia", bandera: true, resultadoDeLaAccion: new ViewResult());

            Assert.Equal(0, _aviso.Invalidaciones);
        }

        [Fact]
        public async Task SiUnaLlamadaRecibioLicenciaVencida_UnJsonNoSeToca()
        {
            _aviso.Estado = new LicenciaEstadoDTO { Estado = "vigente" };
            var json = new JsonResult(new { resultado = false, mensaje = "x" });

            var (_, ejecutado) = await Ejecutar(bandera: true, resultadoDeLaAccion: json);

            Assert.Same(json, ejecutado!.Result);
        }

        [Fact]
        public async Task EnLaPantallaDeLicencia_LaVistaNoSeReemplaza()
        {
            _aviso.Estado = new LicenciaEstadoDTO { Estado = "vencida" };
            var vista = new ViewResult();

            var (_, ejecutado) = await Ejecutar("Licencia", bandera: true, resultadoDeLaAccion: vista);

            Assert.Same(vista, ejecutado!.Result);
        }
    }
}
