using System.Net;
using System.Text;
using Web.ApiClient.Autenticacion;
using Web.ApiClient.Clientes;
using Xunit;

namespace Web.Tests
{
    public class LicenciaApiClientTests
    {
        private sealed class Falso : HttpMessageHandler
        {
            public Func<HttpResponseMessage> Respuesta { get; set; } = () => new HttpResponseMessage(HttpStatusCode.OK);
            public HttpMethod? Metodo { get; private set; }
            public string? Ruta { get; private set; }
            public string? Cuerpo { get; private set; }
            public string? TipoContenido { get; private set; }

            protected override async Task<HttpResponseMessage> SendAsync(HttpRequestMessage request, CancellationToken cancellationToken)
            {
                Metodo = request.Method;
                Ruta = request.RequestUri!.AbsolutePath.TrimStart('/');
                Cuerpo = request.Content is null ? null : await request.Content.ReadAsStringAsync(cancellationToken);
                TipoContenido = request.Content?.Headers.ContentType?.MediaType;
                return Respuesta();
            }
        }

        private readonly Falso _falso = new();
        private LicenciaApiClient Cliente() => new(new HttpClient(_falso) { BaseAddress = new Uri("http://api.test/") });

        private static HttpResponseMessage Json(HttpStatusCode estado, string json) =>
            new(estado) { Content = new StringContent(json, Encoding.UTF8, "application/json") };

        [Fact]
        public async Task Obtener_LeeElEstado()
        {
            _falso.Respuesta = () => Json(HttpStatusCode.OK,
                "{\"resultado\":true,\"mensaje\":\"\",\"dato\":{\"estado\":\"gracia\",\"diasRestantes\":4,\"cliente\":\"ACME\",\"maxUsuarios\":5,\"modulos\":[\"Ventas\"],\"todosLosModulos\":false}}");

            var r = await Cliente().ObtenerAsync();

            Assert.True(r.Resultado);
            Assert.Equal("api/Licencia", _falso.Ruta);
            Assert.Equal("gracia", r.Dato!.Estado);
            Assert.Equal(4, r.Dato.DiasRestantes);
            Assert.Equal("ACME", r.Dato.Cliente);
            Assert.Equal(new[] { "Ventas" }, r.Dato.Modulos);
        }

        [Fact]
        public async Task ObtenerDetalle_LeeLosCamposDelDetalle()
        {
            _falso.Respuesta = () => Json(HttpStatusCode.OK,
                "{\"resultado\":true,\"mensaje\":\"\",\"dato\":{\"estado\":\"vigente\",\"tieneClave\":true,\"claveEnmascarada\":\"GESC-ABCD-****-****-PQRS\",\"usuariosActivos\":3,\"sucursalesActivas\":1,\"sincronizacionConfigurada\":true,\"ultimoError\":\"x\"}}");

            var r = await Cliente().ObtenerDetalleAsync();

            Assert.Equal("api/Licencia/Detalle", _falso.Ruta);
            Assert.True(r.Dato!.TieneClave);
            Assert.Equal("GESC-ABCD-****-****-PQRS", r.Dato.ClaveEnmascarada);
            Assert.Equal(3, r.Dato.UsuariosActivos);
            Assert.True(r.Dato.SincronizacionConfigurada);
            Assert.Equal("x", r.Dato.UltimoError);
        }

        [Fact]
        public async Task GuardarClave_HaceUnPutConLaClave()
        {
            _falso.Respuesta = () => Json(HttpStatusCode.OK, "{\"resultado\":true,\"mensaje\":\"Clave de instalación guardada.\",\"dato\":true}");

            var r = await Cliente().GuardarClaveAsync("GESC-TEST-TEST-TEST-TEST");

            Assert.True(r.Resultado);
            Assert.Equal(HttpMethod.Put, _falso.Metodo);
            Assert.Equal("api/Licencia/Clave", _falso.Ruta);
            Assert.Contains("\"clave\":\"GESC-TEST-TEST-TEST-TEST\"", _falso.Cuerpo);
        }

        [Fact]
        public async Task GuardarArchivo_EnviaElTextoComoFormulario()
        {
            _falso.Respuesta = () => Json(HttpStatusCode.OK, "{\"resultado\":true,\"mensaje\":\"Licencia guardada.\",\"dato\":true}");

            await Cliente().GuardarArchivoAsync("abc.def");

            Assert.Equal(HttpMethod.Post, _falso.Metodo);
            Assert.Equal("api/Licencia/Archivo", _falso.Ruta);
            Assert.Equal("application/x-www-form-urlencoded", _falso.TipoContenido);
            Assert.Equal("texto=abc.def", _falso.Cuerpo);
        }

        [Fact]
        public async Task Sincronizar_HaceUnPost()
        {
            _falso.Respuesta = () => Json(HttpStatusCode.OK, "{\"resultado\":true,\"mensaje\":\"Licencia actualizada.\",\"dato\":true}");

            var r = await Cliente().SincronizarAsync();

            Assert.True(r.Resultado);
            Assert.Equal(HttpMethod.Post, _falso.Metodo);
            Assert.Equal("api/Licencia/Sincronizar", _falso.Ruta);
        }

        [Fact]
        public async Task LicenciaVencida_DevuelveElMensajeDeLaApiYNoElDeSesionExpirada()
        {
            _falso.Respuesta = () =>
            {
                var r = Json(HttpStatusCode.Forbidden,
                    "{\"resultado\":false,\"mensaje\":\"La licencia del sistema está vencida o no es válida. Renuévala en Administración → Licencia.\",\"codigo\":\"LICENCIA_VENCIDA\"}");
                r.Headers.Add(AuthConstants.CabeceraLicenciaCodigo, AuthConstants.CodigoLicenciaVencida);
                return r;
            };

            var r = await Cliente().ObtenerAsync();

            Assert.False(r.Resultado);
            Assert.Equal("La licencia del sistema está vencida o no es válida. Renuévala en Administración → Licencia.", r.Mensaje);
        }

        [Fact]
        public async Task Un403SinElCodigo_SigueDandoElMensajeGenerico()
        {
            _falso.Respuesta = () => Json(HttpStatusCode.Forbidden, "{\"resultado\":false,\"mensaje\":\"No tienes permiso para realizar esta acción.\"}");

            var r = await Cliente().ObtenerAsync();

            Assert.False(r.Resultado);
            Assert.Equal("Tu sesión expiró o no tienes permisos. Por favor inicia sesión nuevamente.", r.Mensaje);
        }
    }
}
