using System.Net;
using System.Security.Claims;
using Microsoft.AspNetCore.Http;
using Web.ApiClient.Autenticacion;
using Xunit;

namespace Web.Tests
{
    public class JwtAuthorizationHandlerTests
    {
        private sealed class Interno : HttpMessageHandler
        {
            public Func<HttpResponseMessage> Respuesta { get; set; } = () => new HttpResponseMessage(HttpStatusCode.OK);
            public HttpRequestMessage? Solicitud { get; private set; }

            protected override Task<HttpResponseMessage> SendAsync(HttpRequestMessage request, CancellationToken cancellationToken)
            {
                Solicitud = request;
                return Task.FromResult(Respuesta());
            }
        }

        private static (HttpClient Cliente, DefaultHttpContext Contexto, Interno Interno) Crear(string? token = "TOKEN-DE-PRUEBA")
        {
            var contexto = new DefaultHttpContext();
            if (token is not null)
                contexto.User = new ClaimsPrincipal(new ClaimsIdentity(new[] { new Claim(AuthConstants.ClaimJwtToken, token) }, "Test"));
            var interno = new Interno();
            var handler = new JwtAuthorizationHandler(new HttpContextAccessor { HttpContext = contexto }) { InnerHandler = interno };
            return (new HttpClient(handler) { BaseAddress = new Uri("http://api.test") }, contexto, interno);
        }

        private static HttpResponseMessage Prohibida(string? codigo)
        {
            var r = new HttpResponseMessage(HttpStatusCode.Forbidden);
            if (codigo is not null)
                r.Headers.Add(AuthConstants.CabeceraLicenciaCodigo, codigo);
            return r;
        }

        [Fact]
        public async Task AdjuntaElJwtComoBearer()
        {
            var (cliente, _, interno) = Crear();

            await cliente.GetAsync("api/algo");

            Assert.Equal("Bearer", interno.Solicitud!.Headers.Authorization!.Scheme);
            Assert.Equal("TOKEN-DE-PRUEBA", interno.Solicitud.Headers.Authorization.Parameter);
        }

        [Fact]
        public async Task Un403ConElCodigoDeLicencia_MarcaLaPeticion()
        {
            var (cliente, contexto, interno) = Crear();
            interno.Respuesta = () => Prohibida(AuthConstants.CodigoLicenciaVencida);

            await cliente.GetAsync("api/algo");

            Assert.True(contexto.Items.ContainsKey(AuthConstants.ItemLicenciaVencida));
        }

        [Fact]
        public async Task Un403SinElCodigo_NoMarca()
        {
            var (cliente, contexto, interno) = Crear();
            interno.Respuesta = () => Prohibida(null);

            await cliente.GetAsync("api/algo");

            Assert.False(contexto.Items.ContainsKey(AuthConstants.ItemLicenciaVencida));
        }

        [Fact]
        public async Task LaCabeceraEnUnaRespuestaCorrecta_NoMarca()
        {
            var (cliente, contexto, interno) = Crear();
            interno.Respuesta = () =>
            {
                var r = new HttpResponseMessage(HttpStatusCode.OK);
                r.Headers.Add(AuthConstants.CabeceraLicenciaCodigo, AuthConstants.CodigoLicenciaVencida);
                return r;
            };

            await cliente.GetAsync("api/algo");

            Assert.False(contexto.Items.ContainsKey(AuthConstants.ItemLicenciaVencida));
        }

        [Fact]
        public async Task SinHttpContext_NoFalla()
        {
            var interno = new Interno { Respuesta = () => Prohibida(AuthConstants.CodigoLicenciaVencida) };
            var handler = new JwtAuthorizationHandler(new HttpContextAccessor()) { InnerHandler = interno };

            var respuesta = await new HttpClient(handler) { BaseAddress = new Uri("http://api.test") }.GetAsync("api/algo");

            Assert.Equal(HttpStatusCode.Forbidden, respuesta.StatusCode);
        }
    }
}
