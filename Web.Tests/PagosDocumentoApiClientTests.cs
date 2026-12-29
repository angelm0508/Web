using System.Net;
using System.Text;
using Web.ApiClient.Clientes;
using Xunit;

namespace Web.Tests
{
    public class PagosDocumentoApiClientTests
    {
        private sealed class Captura : HttpMessageHandler
        {
            public string? Ruta;

            protected override Task<HttpResponseMessage> SendAsync(HttpRequestMessage request, CancellationToken cancellationToken)
            {
                Ruta = request.RequestUri!.AbsolutePath;
                return Task.FromResult(new HttpResponseMessage(HttpStatusCode.OK)
                {
                    Content = new StringContent(
                        "{\"resultado\":true,\"dato\":[{\"entry\":7,\"numDoc\":3,\"montoAplicado\":40.5,\"formasPago\":\"Cheque\",\"referencias\":\"123\"}]}",
                        Encoding.UTF8, "application/json")
                });
            }
        }

        private static HttpClient Http(Captura captura) => new(captura) { BaseAddress = new Uri("http://api.test/") };

        [Fact]
        public async Task PagosDeUnaFacturaDeVenta()
        {
            var captura = new Captura();

            var respuesta = await new PagoRecibidoApiClient(Http(captura)).ObtenerPorFacturaAsync(12);

            Assert.Equal("/api/Factura/12/Pagos", captura.Ruta);
            var pago = Assert.Single(respuesta.Dato!);
            Assert.Equal((7, 3, 40.5m, "Cheque", "123"), (pago.Entry, pago.NumDoc, pago.MontoAplicado, pago.FormasPago, pago.Referencias));
        }

        [Fact]
        public async Task PagosDeUnaFacturaDeCompra()
        {
            var captura = new Captura();

            await new PagoEfectuadoApiClient(Http(captura)).ObtenerPorFacturaAsync(8);

            Assert.Equal("/api/FacturaCompra/8/Pagos", captura.Ruta);
        }
    }
}
