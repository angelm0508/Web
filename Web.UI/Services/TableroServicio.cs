using System.Globalization;
using System.Text.Json;
using Web.ApiClient.Clientes;
using Web.UI.Models.Home;

namespace Web.UI.Services
{
    /// <summary>
    /// Arma las ventas, créditos y pagos del inicio con los reportes de la API: así las cifras coinciden con las de Reportes
    /// y la API aplica el permiso de cada uno. Un fallo nunca tumba el inicio.
    /// </summary>
    public class TableroServicio
    {
        // Se piden explícitas: el código del socio (para registrar el pago) está oculto por defecto en el reporte.
        private static readonly string[] ColumnasSaldos = { "tipo", "numDoc", "codigoSn", "nombreSn", "vencimiento", "moneda", "saldo" };

        private readonly IReporteApiClient _reportes;

        public TableroServicio(IReporteApiClient reportes) => _reportes = reportes;

        public async Task<TableroVentas> VentasAsync(string? periodo, DateOnly hoy, bool conCobros)
        {
            var rango = CalculoTablero.Rango(periodo, hoy);
            var desde = CalculoTablero.PrimerDiaNecesario(rango, hoy);

            var porDia = EjecutarAsync("utilidad-por-periodo", Fechas(desde, hoy, ("periodo", "DIA")));
            var documentos = EjecutarAsync("ventas-por-documento", Fechas(rango.Desde, rango.Hasta));
            var top = EjecutarAsync("articulos-mas-vendidos", Fechas(rango.Desde, rango.Hasta, ("primeros", "5")));
            var pagos = conCobros ? EjecutarAsync("pagos-recibidos", Fechas(rango.Desde, rango.Hasta)) : Task.FromResult<JsonElement?>(null);
            await Task.WhenAll(porDia, documentos, top, pagos);

            if (porDia.Result is not { } dias || documentos.Result is not { } docs)
                return new TableroVentas { Error = true, Rango = rango };

            var moneda = CalculoTablero.MonedaPrincipal(dias);
            return new TableroVentas
            {
                Rango = rango,
                PorMoneda = CalculoTablero.Ventas(dias, docs, rango),
                Grafica = CalculoTablero.Serie30Dias(dias, moneda, hoy),
                MonedaGrafica = moneda,
                TopArticulos = top.Result is { } t ? CalculoTablero.TopArticulos(t) : Array.Empty<ArticuloVendido>(),
                Cobrado = pagos.Result is { } p ? CalculoTablero.Cobrado(p, rango) : null
            };
        }

        public async Task<TableroCobros> CobrosAsync(DateOnly hoy)
        {
            var cobrar = EjecutarAsync("facturas-por-cobrar", new(), ColumnasSaldos);
            var pagar = EjecutarAsync("facturas-por-pagar", new(), ColumnasSaldos);
            await Task.WhenAll(cobrar, pagar);
            return new TableroCobros
            {
                PorCobrar = cobrar.Result is { } c ? CalculoTablero.Saldos(c, hoy) : null,
                PorPagar = pagar.Result is { } p ? CalculoTablero.Saldos(p, hoy) : null
            };
        }

        private static Dictionary<string, object> Fechas(DateOnly desde, DateOnly hasta, params (string Campo, string Valor)[] otros)
        {
            var filtros = new Dictionary<string, object>
            {
                ["fechas"] = new { desde = desde.ToString("yyyy-MM-dd", CultureInfo.InvariantCulture), hasta = hasta.ToString("yyyy-MM-dd", CultureInfo.InvariantCulture) }
            };
            foreach (var (campo, valor) in otros) filtros[campo] = new { valor };
            return filtros;
        }

        private async Task<JsonElement?> EjecutarAsync(string codigo, Dictionary<string, object> filtros, string[]? columnas = null)
        {
            try
            {
                var respuesta = await _reportes.EjecutarAsync(codigo, JsonSerializer.SerializeToElement(new { filtros, columnas = columnas ?? Array.Empty<string>() }));
                return respuesta.Resultado ? respuesta.Dato : null;
            }
            catch (Exception)
            {
                return null;
            }
        }
    }
}
