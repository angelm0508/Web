using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text.Json;
using Web.ApiClient.Autenticacion;
using Web.ApiClient.Dtos;
using Web.ApiClient.Dtos.CreditoCliente;

namespace Web.ApiClient
{
    /// <summary>
    /// Maneja de forma centralizada el envío HTTP y la deserialización de las respuestas de la API,
    /// que siempre viajan como Respuesta&lt;T&gt; (éxito, 400 y 404 incluidos). Evita repetir este
    /// manejo en cada uno de los clientes tipados de recurso.
    /// </summary>
    public abstract class ApiClientBase
    {
        private static readonly JsonSerializerOptions JsonOptions = new(JsonSerializerDefaults.Web);

        protected readonly HttpClient Http;

        protected ApiClientBase(HttpClient http)
        {
            Http = http;
        }

        protected Task<Respuesta<T>> GetAsync<T>(string url) =>
            EnviarAsync<T>(() => Http.GetAsync(url));

        protected Task<Respuesta<T>> PostAsync<T>(string url, object body) =>
            EnviarAsync<T>(() => Http.PostAsJsonAsync(url, body, JsonOptions));

        protected Task<Respuesta<T>> PutAsync<T>(string url, object body) =>
            EnviarAsync<T>(() => Http.PutAsJsonAsync(url, body, JsonOptions));

        protected Task<Respuesta<T>> DeleteAsync<T>(string url) =>
            EnviarAsync<T>(() => Http.DeleteAsync(url));

        /// <summary>
        /// PUT <c>multipart/form-data</c> con un único archivo en el campo <paramref name="campo"/>. Pasa por el mismo
        /// <c>EnviarAsync</c> que el resto, así que nunca lanza: un error de conexión o de tipo de contenido sale como
        /// <c>Resultado = false</c>.
        /// </summary>
        protected Task<Respuesta<T>> PutArchivoAsync<T>(string url, string campo, string nombreArchivo, string contentType, byte[] contenido) =>
            EnviarAsync<T>(async () =>
            {
                using var formulario = new MultipartFormDataContent();
                var archivo = new ByteArrayContent(contenido);
                archivo.Headers.ContentType = MediaTypeHeaderValue.Parse(contentType);
                formulario.Add(archivo, campo, nombreArchivo);
                return await Http.PutAsync(url, formulario);
            });

        /// <summary>POST <c>application/x-www-form-urlencoded</c> (campos simples, p. ej. un texto largo que la API lee con [FromForm]).</summary>
        protected Task<Respuesta<T>> PostFormAsync<T>(string url, IEnumerable<KeyValuePair<string, string>> campos) =>
            EnviarAsync<T>(() => Http.PostAsync(url, new FormUrlEncodedContent(campos)));

        /// <summary>
        /// GET de un recurso binario (p. ej. una imagen). No lanza: <c>Ok = false</c> ante cualquier error, 404 incluido.
        /// </summary>
        protected async Task<(bool Ok, byte[]? Contenido, string? ContentType, string? ETag)> GetBytesAsync(string url)
        {
            try
            {
                using var response = await Http.GetAsync(url);
                if (!response.IsSuccessStatusCode)
                {
                    return (false, null, null, null);
                }

                var contenido = await response.Content.ReadAsByteArrayAsync();
                return (true, contenido, response.Content.Headers.ContentType?.MediaType, response.Headers.ETag?.Tag);
            }
            catch (Exception)
            {
                return (false, null, null, null);
            }
        }

        /// <summary>
        /// POST para las altas sujetas al control de crédito: igual que <see cref="PostAsync{T}"/>, pero si la API
        /// responde 409 con el detalle en "credito" lo deja en <see cref="RespuestaCredito{T}.Credito"/>.
        /// </summary>
        protected Task<RespuestaCredito<T>> PostConCreditoAsync<T>(string url, object body) =>
            EnviarCoreAsync<T, RespuestaCredito<T>>(() => Http.PostAsJsonAsync(url, body, JsonOptions));

        /// <summary>PUT equivalente a <see cref="PostConCreditoAsync{T}"/> (reapertura de pedido).</summary>
        protected Task<RespuestaCredito<T>> PutConCreditoAsync<T>(string url, object body) =>
            EnviarCoreAsync<T, RespuestaCredito<T>>(() => Http.PutAsJsonAsync(url, body, JsonOptions));

        private static Task<Respuesta<T>> EnviarAsync<T>(Func<Task<HttpResponseMessage>> enviar) =>
            EnviarCoreAsync<T, Respuesta<T>>(enviar);

        // Núcleo compartido: TRespuesta decide si además se lee la propiedad opcional "credito" del cuerpo
        // (RespuestaCredito<T>) o se devuelve la Respuesta<T> de siempre.
        private static async Task<TRespuesta> EnviarCoreAsync<T, TRespuesta>(Func<Task<HttpResponseMessage>> enviar)
            where TRespuesta : Respuesta<T>, new()
        {
            try
            {
                using var response = await enviar();

                // Con la licencia vencida (403 + X-Licencia-Codigo) el flujo sigue y se lee el mensaje del cuerpo de la API.
                if ((response.StatusCode == HttpStatusCode.Unauthorized || response.StatusCode == HttpStatusCode.Forbidden)
                    && !JwtAuthorizationHandler.EsLicenciaVencida(response))
                {
                    return new TRespuesta
                    {
                        Resultado = false,
                        Mensaje = "Tu sesión expiró o no tienes permisos. Por favor inicia sesión nuevamente."
                    };
                }

                var contenido = await response.Content.ReadAsStringAsync();
                if (string.IsNullOrWhiteSpace(contenido))
                {
                    return new TRespuesta
                    {
                        Resultado = false,
                        Mensaje = "La API devolvió una respuesta vacía o inesperada."
                    };
                }

                // Se parsea a mano (en vez de deserializar Respuesta<T> completo de una vez) porque, para T
                // de tipo valor (bool, int), "T? Dato" en un genérico sin restricción NO se convierte en
                // Nullable<T> en tiempo de ejecución -- sigue siendo T puro, y un "dato": null en la respuesta
                // (los 400/404 de la API siempre lo traen así) rompería la deserialización directa.
                using var documento = JsonDocument.Parse(contenido);
                var raiz = documento.RootElement;

                var resultado = raiz.TryGetProperty("resultado", out var resultadoEl) && resultadoEl.ValueKind == JsonValueKind.True;
                var mensaje = raiz.TryGetProperty("mensaje", out var mensajeEl) ? mensajeEl.GetString() ?? string.Empty : string.Empty;

                T? dato = default;
                if (raiz.TryGetProperty("dato", out var datoEl) && datoEl.ValueKind != JsonValueKind.Null)
                {
                    dato = datoEl.Deserialize<T>(JsonOptions);
                }

                var respuesta = new TRespuesta { Dato = dato, Resultado = resultado, Mensaje = mensaje };

                if (respuesta is RespuestaCredito<T> conCredito
                    && raiz.TryGetProperty("credito", out var creditoEl) && creditoEl.ValueKind == JsonValueKind.Object)
                {
                    try
                    {
                        conCredito.Credito = creditoEl.Deserialize<CreditoExcedidoDTO>(JsonOptions);
                    }
                    catch (JsonException)
                    {
                        // Detalle de crédito ilegible: se conserva el mensaje de la API sin el detalle.
                    }
                }

                return respuesta;
            }
            catch (Exception ex)
            {
                return new TRespuesta
                {
                    Resultado = false,
                    Mensaje = $"No se pudo conectar con la API: {ex.Message}"
                };
            }
        }
    }
}
