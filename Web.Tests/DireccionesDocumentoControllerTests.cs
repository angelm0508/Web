using System.Net;
using System.Security.Claims;
using System.Text;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;
using Web.ApiClient.Clientes;
using Web.ApiClient.Dtos.DireccionDocumento;
using Web.UI.Controllers;
using Web.UI.Models;
using Xunit;

namespace Web.Tests;

public class DireccionesDocumentoControllerTests
{
    /// <summary>API simulada: responde datos o un fallo según el recurso pedido.</summary>
    private sealed class Api : HttpMessageHandler
    {
        public string? Falla;
        public string Recepcion = "{\"calle\":\"1a calle\",\"pais\":\"GT\"}";
        public List<string> Rutas { get; } = new();
        public List<string> Consultas { get; } = new();

        protected override Task<HttpResponseMessage> SendAsync(HttpRequestMessage request, CancellationToken cancellationToken)
        {
            var ruta = request.RequestUri!.AbsolutePath;
            Rutas.Add(ruta);
            Consultas.Add(request.RequestUri.Query);
            if (ruta == Falla)
                return Task.FromResult(new HttpResponseMessage(HttpStatusCode.InternalServerError));

            var dato = ruta switch
            {
                "/api/DireccionDocumento/DeSocio" => "[{\"direccion\":\"CASA\",\"codigoSn\":\"C1\",\"tipoDireccion\":\"ENV\"}]",
                "/api/DireccionDocumento/Recepcion" => Recepcion,
                _ => "[]"
            };
            return Task.FromResult(new HttpResponseMessage(HttpStatusCode.OK)
            {
                Content = new StringContent($"{{\"resultado\":true,\"dato\":{dato}}}", Encoding.UTF8, "application/json")
            });
        }
    }

    private static DireccionesDocumentoController Controlador(Api api, bool verSocios = true)
    {
        var http = new HttpClient(api) { BaseAddress = new Uri("http://api.test/") };
        var claims = verSocios ? new[] { new Claim("SuperUsuario", "S") } : Array.Empty<Claim>();
        return new DireccionesDocumentoController(
            new DireccionDocumentoApiClient(http),
            new PaisApiClient(http),
            new DepartamentoApiClient(http),
            new MunicipioApiClient(http))
        {
            ControllerContext = new ControllerContext
            {
                HttpContext = new DefaultHttpContext { User = new ClaimsPrincipal(new ClaimsIdentity(claims, "test")) }
            }
        };
    }

    [Theory]
    [InlineData("/api/Pais")]
    [InlineData("/api/Departamento")]
    [InlineData("/api/Municipio")]
    public async Task Catalogos_SiFallaUno_Responde502(string ruta)
    {
        var r = await Controlador(new Api { Falla = ruta }).Catalogos();

        Assert.Equal(502, Assert.IsType<StatusCodeResult>(r).StatusCode);
    }

    [Fact]
    public async Task Catalogos_SinFallos_RespondeLasListas()
    {
        Assert.IsType<JsonResult>(await Controlador(new Api()).Catalogos());
    }

    [Fact]
    public async Task DeSocio_SiFallaLaApi_Responde502()
    {
        var r = await Controlador(new Api { Falla = "/api/DireccionDocumento/DeSocio" }).DeSocio("C1");

        Assert.Equal(502, Assert.IsType<StatusCodeResult>(r).StatusCode);
    }

    [Fact]
    public async Task DeSocio_SinPermiso_Responde403SinLlamarALaApi()
    {
        var api = new Api();

        var r = await Controlador(api, verSocios: false).DeSocio("C1");

        Assert.Equal(403, Assert.IsType<StatusCodeResult>(r).StatusCode);
        Assert.Empty(api.Rutas);
    }

    [Fact]
    public async Task DeSocio_ConPermiso_PideSoloLasDelSocio()
    {
        var api = new Api();

        var r = await Controlador(api).DeSocio("C 1&2");

        Assert.Equal("/api/DireccionDocumento/DeSocio", Assert.Single(api.Rutas));
        Assert.Equal("?codigoSn=C%201%262", Assert.Single(api.Consultas));
        Assert.IsType<JsonResult>(r);
    }

    [Fact]
    public async Task DeSocio_ConPermiso_RespondeLasDelSocio()
    {
        var r = await Controlador(new Api()).DeSocio("C1");

        var lista = Assert.IsAssignableFrom<IEnumerable<DireccionDeSocio>>(Assert.IsType<JsonResult>(r).Value);
        Assert.Equal("CASA", Assert.Single(lista).Codigo);
    }

    [Fact]
    public async Task Recepcion_SinPermisos_RespondeLaDireccionDeLaSucursal()
    {
        var api = new Api();

        var r = await Controlador(api, verSocios: false).Recepcion("S 1");

        Assert.Equal("?codSucursal=S%201", Assert.Single(api.Consultas));
        var direccion = Assert.IsType<DireccionDocumentoDTO>(Assert.IsType<JsonResult>(r).Value);
        Assert.Equal("1a calle", direccion.Calle);
        Assert.Equal("GT", direccion.Pais);
    }

    [Fact]
    public async Task Recepcion_SinDireccion_RespondeNull()
    {
        var r = await Controlador(new Api { Recepcion = "null" }).Recepcion(null);

        Assert.Null(Assert.IsType<JsonResult>(r).Value);
    }

    [Fact]
    public async Task Recepcion_SiFallaLaApi_Responde502()
    {
        var r = await Controlador(new Api { Falla = "/api/DireccionDocumento/Recepcion" }).Recepcion("S1");

        Assert.Equal(502, Assert.IsType<StatusCodeResult>(r).StatusCode);
    }
}
