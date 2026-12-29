using System.Net;
using System.Security.Claims;
using System.Text;
using System.Text.Json;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;
using Web.ApiClient.Clientes;
using Web.ApiClient.Dtos.Cotizacion;
using Web.ApiClient.Dtos.DireccionDocumento;
using Web.ApiClient.Dtos.Entrega;
using Web.ApiClient.Dtos.Factura;
using Web.ApiClient.Dtos.NotaCredito;
using Web.ApiClient.Dtos.NotaDebito;
using Web.ApiClient.Dtos.Pedido;
using Web.UI.Controllers;
using Xunit;

namespace Web.Tests;

/// <summary>Los formularios de ventas no pierden las direcciones entre la API y la vista (ni al volver).</summary>
public class DireccionesVentasControllerTests
{
    private const string Direcciones = "{\"envio\":{\"calle\":\"calle envio\"},\"facturacion\":{\"calle\":\"calle fac\"}}";

    private sealed class Api : HttpMessageHandler
    {
        public List<(HttpMethod Metodo, string Ruta, string Cuerpo)> Peticiones { get; } = new();

        protected override async Task<HttpResponseMessage> SendAsync(HttpRequestMessage request, CancellationToken cancellationToken)
        {
            var ruta = request.RequestUri!.AbsolutePath;
            var cuerpo = request.Content is null ? "" : await request.Content.ReadAsStringAsync(cancellationToken);
            Peticiones.Add((request.Method, ruta, cuerpo));

            var partes = ruta.Trim('/').Split('/');
            var dato = request.Method != HttpMethod.Get ? "1"
                : partes[1] == "DocumentoBase" ? $"{{\"cabecera\":{{\"direcciones\":{Direcciones}}},\"lineas\":[]}}"
                : partes.Length == 3 && partes[2] == "5" && partes[1] is "Pedido" or "Entrega" or "Factura" or "NotaCredito" or "NotaDebito"
                    ? $"{{\"direcciones\":{Direcciones}}}"
                    : "null";
            return new HttpResponseMessage(HttpStatusCode.OK)
            {
                Content = new StringContent($"{{\"resultado\":true,\"dato\":{dato}}}", Encoding.UTF8, "application/json")
            };
        }
    }

    /// <summary>El controlador con clientes reales de la API sobre el manejador simulado.</summary>
    private static T Controlador<T>(Api api) where T : Controller
    {
        var http = new HttpClient(api) { BaseAddress = new Uri("http://api.test/") };
        var constructor = typeof(T).GetConstructors().Single();
        var clientes = constructor.GetParameters().Select(p =>
        {
            var tipo = p.ParameterType.Assembly.GetTypes().Single(t => t.IsClass && !t.IsAbstract && p.ParameterType.IsAssignableFrom(t));
            return Activator.CreateInstance(tipo, http);
        }).ToArray();

        var controlador = (T)constructor.Invoke(clientes);
        controlador.ControllerContext = new ControllerContext
        {
            HttpContext = new DefaultHttpContext
            {
                User = new ClaimsPrincipal(new ClaimsIdentity(new[] { new Claim("SuperUsuario", "S") }, "test"))
            }
        };
        return controlador;
    }

    private static void TieneDirecciones(DireccionesDocumentoDTO? direcciones)
    {
        Assert.Equal("calle envio", direcciones?.Envio?.Calle);
        Assert.Equal("calle fac", direcciones?.Facturacion?.Calle);
    }

    private static TModelo Modelo<TModelo>(IActionResult resultado) =>
        Assert.IsType<TModelo>(Assert.IsType<PartialViewResult>(resultado).Model);

    [Fact]
    public async Task AlAbrirUnDocumento_LasDireccionesLleganAlFormulario()
    {
        TieneDirecciones(Modelo<PedidoCrearDTO>(await Controlador<PedidosController>(new Api()).FormularioEditar(5)).Direcciones);
        TieneDirecciones(Modelo<EntregaCrearDTO>(await Controlador<EntregasController>(new Api()).FormularioEditar(5)).Direcciones);
        TieneDirecciones(Modelo<FacturaCrearDTO>(await Controlador<FacturasController>(new Api()).FormularioEditar(5)).Direcciones);
        TieneDirecciones(Modelo<NotaCreditoCrearDTO>(await Controlador<NotasCreditoController>(new Api()).FormularioEditar(5)).Direcciones);
        TieneDirecciones(Modelo<NotaDebitoCrearDTO>(await Controlador<NotasDebitoController>(new Api()).FormularioEditar(5)).Direcciones);
    }

    [Fact]
    public async Task AlCopiarA_LasDireccionesDelOrigenLleganAlFormulario()
    {
        TieneDirecciones(Modelo<PedidoCrearDTO>(await Controlador<PedidosController>(new Api()).FormularioCrear(3, 9)).Direcciones);
        TieneDirecciones(Modelo<EntregaCrearDTO>(await Controlador<EntregasController>(new Api()).FormularioCrear(4, 9)).Direcciones);
        TieneDirecciones(Modelo<FacturaCrearDTO>(await Controlador<FacturasController>(new Api()).FormularioCrear(4, 9)).Direcciones);
    }

    private static DireccionesDocumentoDTO Escritas() => new()
    {
        Envio = new DireccionDocumentoDTO { Calle = "calle envio" },
        Facturacion = new DireccionDocumentoDTO { Calle = "calle fac" }
    };

    /// <summary>Al crear con ese controlador, la API recibe las direcciones del formulario.</summary>
    private static async Task CreaConDirecciones<T>(Func<T, Task<IActionResult>> crear) where T : Controller
    {
        var api = new Api();
        await crear(Controlador<T>(api));

        using var json = JsonDocument.Parse(api.Peticiones.Single(p => p.Metodo == HttpMethod.Post).Cuerpo);
        var enviado = json.RootElement.EnumerateObject().Single(p => p.Name.Equals("direcciones", StringComparison.OrdinalIgnoreCase)).Value;
        TieneDirecciones(enviado.Deserialize<DireccionesDocumentoDTO>(new JsonSerializerOptions(JsonSerializerDefaults.Web)));
    }

    [Fact]
    public async Task AlCrearUnDocumento_LasDireccionesViajanALaApi()
    {
        await CreaConDirecciones<CotizacionesController>(c => c.Crear(new CotizacionCrearDTO { Direcciones = Escritas() }));
        await CreaConDirecciones<PedidosController>(c => c.Crear(new PedidoCrearDTO { Direcciones = Escritas() }));
        await CreaConDirecciones<EntregasController>(c => c.Crear(new EntregaCrearDTO { Direcciones = Escritas() }));
        await CreaConDirecciones<FacturasController>(c => c.Crear(new FacturaCrearDTO { Direcciones = Escritas() }));
        await CreaConDirecciones<NotasCreditoController>(c => c.Crear(new NotaCreditoCrearDTO { Direcciones = Escritas() }));
        await CreaConDirecciones<NotasDebitoController>(c => c.Crear(new NotaDebitoCrearDTO { Direcciones = Escritas() }));
    }

    [Fact]
    public async Task AlActualizarUnPedido_LasDireccionesViajanALaApi()
    {
        var api = new Api();
        var dto = new PedidoCrearDTO
        {
            Direcciones = new DireccionesDocumentoDTO
            {
                Envio = new DireccionDocumentoDTO { Calle = "calle envio" },
                Facturacion = new DireccionDocumentoDTO { Calle = "calle fac" }
            }
        };

        await Controlador<PedidosController>(api).Editar(5, dto);

        var cuerpo = api.Peticiones.Single(p => p.Metodo == HttpMethod.Put).Cuerpo;
        using var json = JsonDocument.Parse(cuerpo);
        var enviado = json.RootElement.EnumerateObject().Single(p => p.Name.Equals("direcciones", StringComparison.OrdinalIgnoreCase)).Value;
        TieneDirecciones(enviado.Deserialize<DireccionesDocumentoDTO>(new JsonSerializerOptions(JsonSerializerDefaults.Web)));
    }
}
