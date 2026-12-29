using System.Net;
using System.Security.Claims;
using System.Text;
using System.Text.Json;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;
using Web.ApiClient.Clientes;
using Web.ApiClient.Dtos.DireccionDocumento;
using Web.ApiClient.Dtos.EntregaCompra;
using Web.ApiClient.Dtos.FacturaCompra;
using Web.ApiClient.Dtos.NotaCreditoCompra;
using Web.ApiClient.Dtos.NotaDebitoCompra;
using Web.ApiClient.Dtos.PedidoCompra;
using Web.UI.Controllers;
using Xunit;

namespace Web.Tests;

/// <summary>Los formularios de compras no pierden las direcciones entre la API y la vista (ni al volver).</summary>
public class DireccionesComprasControllerTests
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
                : partes[1] == "DocumentoBaseCompra" ? $"{{\"cabecera\":{{\"direcciones\":{Direcciones}}},\"lineas\":[]}}"
                : partes.Length == 3 && partes[2] == "5" && partes[1] is "PedidoCompra" or "EntregaCompra" or "FacturaCompra" or "NotaCreditoCompra" or "NotaDebitoCompra"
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
        TieneDirecciones(Modelo<PedidoCompraCrearDTO>(await Controlador<PedidosCompraController>(new Api()).FormularioEditar(5)).Direcciones);
        TieneDirecciones(Modelo<EntregaCompraCrearDTO>(await Controlador<EntregasCompraController>(new Api()).FormularioEditar(5)).Direcciones);
        TieneDirecciones(Modelo<FacturaCompraCrearDTO>(await Controlador<FacturasCompraController>(new Api()).FormularioEditar(5)).Direcciones);
        TieneDirecciones(Modelo<NotaCreditoCompraCrearDTO>(await Controlador<NotasCreditoCompraController>(new Api()).FormularioEditar(5)).Direcciones);
        TieneDirecciones(Modelo<NotaDebitoCompraCrearDTO>(await Controlador<NotasDebitoCompraController>(new Api()).FormularioEditar(5)).Direcciones);
    }

    [Fact]
    public async Task AlCopiarA_LasDireccionesDelOrigenLleganAlFormulario()
    {
        TieneDirecciones(Modelo<EntregaCompraCrearDTO>(await Controlador<EntregasCompraController>(new Api()).FormularioCrear(11, 9)).Direcciones);
        TieneDirecciones(Modelo<FacturaCompraCrearDTO>(await Controlador<FacturasCompraController>(new Api()).FormularioCrear(11, 9)).Direcciones);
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
        await CreaConDirecciones<PedidosCompraController>(c => c.Crear(new PedidoCompraCrearDTO { Direcciones = Escritas() }));
        await CreaConDirecciones<EntregasCompraController>(c => c.Crear(new EntregaCompraCrearDTO { Direcciones = Escritas() }));
        await CreaConDirecciones<FacturasCompraController>(c => c.Crear(new FacturaCompraCrearDTO { Direcciones = Escritas() }));
        await CreaConDirecciones<NotasCreditoCompraController>(c => c.Crear(new NotaCreditoCompraCrearDTO { Direcciones = Escritas() }));
        await CreaConDirecciones<NotasDebitoCompraController>(c => c.Crear(new NotaDebitoCompraCrearDTO { Direcciones = Escritas() }));
    }

    [Fact]
    public async Task AlActualizarUnPedidoDeCompra_LasDireccionesViajanALaApi()
    {
        var api = new Api();
        var dto = new PedidoCompraCrearDTO
        {
            Direcciones = new DireccionesDocumentoDTO
            {
                Envio = new DireccionDocumentoDTO { Calle = "calle envio" },
                Facturacion = new DireccionDocumentoDTO { Calle = "calle fac" }
            }
        };

        await Controlador<PedidosCompraController>(api).Editar(5, dto);

        var cuerpo = api.Peticiones.Single(p => p.Metodo == HttpMethod.Put).Cuerpo;
        using var json = JsonDocument.Parse(cuerpo);
        var enviado = json.RootElement.EnumerateObject().Single(p => p.Name.Equals("direcciones", StringComparison.OrdinalIgnoreCase)).Value;
        TieneDirecciones(enviado.Deserialize<DireccionesDocumentoDTO>(new JsonSerializerOptions(JsonSerializerDefaults.Web)));
    }
}
