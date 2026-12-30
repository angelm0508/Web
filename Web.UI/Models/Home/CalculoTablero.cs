using System.Globalization;
using System.Text.Json;

namespace Web.UI.Models.Home
{
    public sealed record RangoTablero(string Periodo, DateOnly Desde, DateOnly Hasta, DateOnly AnteriorDesde, DateOnly AnteriorHasta)
    {
        public bool Contiene(DateOnly f) => f >= Desde && f <= Hasta;
        public bool ContieneAnterior(DateOnly f) => f >= AnteriorDesde && f <= AnteriorHasta;
    }

    /// <summary>Venta del período en una moneda. <see cref="Cambio"/> es el porcentaje contra el período anterior (nulo si no vendió).</summary>
    public sealed record VentasMoneda(string Moneda, decimal Venta, decimal Anterior, decimal Utilidad, int Facturas, decimal Promedio)
    {
        public decimal? Cambio => Anterior > 0 ? Math.Round((Venta - Anterior) / Anterior * 100, 1) : null;
    }

    public sealed record VentaDia(DateOnly Fecha, decimal Venta);

    /// <summary>Documento con saldo; <see cref="Dias"/> negativo = vencido.</summary>
    public sealed record SaldoPendiente(string Tipo, int NumDoc, string Nombre, DateOnly Vencimiento, int Dias, string Moneda, decimal Saldo,
        int Entry = 0, string CodigoSn = "");

    /// <summary>A dónde llevan las flechas de un saldo y el módulo cuyo permiso exige cada una.</summary>
    public sealed record EnlacesSaldo(string ModuloDocumento, string UrlDocumento, string ModuloPago, string UrlPago);

    public sealed record TotalSaldo(string Moneda, decimal Total, decimal Vencido);

    public sealed record Saldos(IReadOnlyList<SaldoPendiente> Proximos, IReadOnlyList<TotalSaldo> Totales);

    public sealed record ArticuloVendido(string Codigo, string Nombre, decimal Cantidad, decimal Venta);

    /// <summary>Cifras del inicio calculadas sobre las filas de los reportes de la API, para que coincidan con ellos.</summary>
    public static class CalculoTablero
    {
        public const int DiasAviso = 7;
        public const int MaximoSaldos = 8;
        public const int DiasGrafica = 30;

        public static RangoTablero Rango(string? periodo, DateOnly hoy)
        {
            switch (periodo)
            {
                case "7":
                    var desde = hoy.AddDays(-6);
                    return new("7", desde, hoy, desde.AddDays(-7), desde.AddDays(-1));
                case "mes":
                    var primero = new DateOnly(hoy.Year, hoy.Month, 1);
                    var anterior = primero.AddMonths(-1);
                    // A fin de mes el anterior puede ser más corto: se toma completo.
                    var dia = hoy.Day == DateTime.DaysInMonth(hoy.Year, hoy.Month)
                        ? DateTime.DaysInMonth(anterior.Year, anterior.Month)
                        : Math.Min(hoy.Day, DateTime.DaysInMonth(anterior.Year, anterior.Month));
                    return new("mes", primero, hoy, anterior, new DateOnly(anterior.Year, anterior.Month, dia));
                default:
                    return new("hoy", hoy, hoy, hoy.AddDays(-1), hoy.AddDays(-1));
            }
        }

        /// <summary>Primer día que hay que pedir a los reportes para cubrir cualquier período y la gráfica.</summary>
        public static DateOnly PrimerDiaNecesario(RangoTablero rango, DateOnly hoy)
        {
            var grafica = hoy.AddDays(1 - DiasGrafica);
            return rango.AnteriorDesde < grafica ? rango.AnteriorDesde : grafica;
        }

        public static IReadOnlyList<VentasMoneda> Ventas(JsonElement porDia, JsonElement documentos, RangoTablero rango)
        {
            var dias = Filas(porDia).Select(f => (Fecha: Fecha(f, "periodo"), Moneda: Texto(f, "moneda"), Venta: Numero(f, "ventaNeta"), Utilidad: Numero(f, "utilidad")))
                .Where(d => rango.Contiene(d.Fecha) || rango.ContieneAnterior(d.Fecha)).ToList();
            var facturas = Filas(documentos).Where(f => Texto(f, "tipo") == "Factura" && rango.Contiene(Fecha(f, "fecha")))
                .Select(f => (Moneda: Texto(f, "moneda"), Importe: Numero(f, "total") - Numero(f, "impuesto"))).ToList();

            var monedas = dias.Select(d => d.Moneda).Concat(facturas.Select(f => f.Moneda)).Distinct().OrderBy(m => m, StringComparer.Ordinal).ToList();
            if (monedas.Count == 0) monedas.Add("");

            return monedas.Select(m =>
            {
                var actuales = dias.Where(d => d.Moneda == m && rango.Contiene(d.Fecha)).ToList();
                var suyas = facturas.Where(f => f.Moneda == m).ToList();
                return new VentasMoneda(m,
                    actuales.Sum(d => d.Venta),
                    dias.Where(d => d.Moneda == m && rango.ContieneAnterior(d.Fecha)).Sum(d => d.Venta),
                    actuales.Sum(d => d.Utilidad),
                    suyas.Count,
                    suyas.Count == 0 ? 0m : Math.Round(suyas.Sum(f => f.Importe) / suyas.Count, 2));
            }).ToList();
        }

        /// <summary>Moneda con más venta en lo leído: la que dibuja la gráfica.</summary>
        public static string MonedaPrincipal(JsonElement porDia) =>
            Filas(porDia).GroupBy(f => Texto(f, "moneda")).OrderByDescending(g => g.Sum(f => Numero(f, "ventaNeta")))
                .Select(g => g.Key).FirstOrDefault() ?? "";

        public static IReadOnlyList<VentaDia> Serie30Dias(JsonElement porDia, string moneda, DateOnly hoy)
        {
            var ventas = Filas(porDia).Where(f => Texto(f, "moneda") == moneda)
                .GroupBy(f => Fecha(f, "periodo")).ToDictionary(g => g.Key, g => g.Sum(f => Numero(f, "ventaNeta")));
            return Enumerable.Range(0, DiasGrafica)
                .Select(i => hoy.AddDays(i + 1 - DiasGrafica))
                .Select(f => new VentaDia(f, ventas.GetValueOrDefault(f)))
                .ToList();
        }

        public static decimal Cobrado(JsonElement pagos, RangoTablero rango) =>
            Filas(pagos).Where(f => rango.Contiene(Fecha(f, "fecha"))).Sum(f => Numero(f, "monto"));

        public static Saldos Saldos(JsonElement filas, DateOnly hoy)
        {
            var todos = Filas(filas).Select(f =>
            {
                var vence = Fecha(f, "vencimiento");
                return new SaldoPendiente(Texto(f, "tipo"), (int)Numero(f, "numDoc"), Texto(f, "nombreSn"), vence,
                    vence.DayNumber - hoy.DayNumber, Texto(f, "moneda"), Numero(f, "saldo"), (int)Numero(f, "entry"), Texto(f, "codigoSn"));
            }).ToList();

            var proximos = todos.Where(s => s.Dias <= DiasAviso).OrderBy(s => s.Vencimiento).ThenBy(s => s.NumDoc).Take(MaximoSaldos).ToList();
            var totales = todos.GroupBy(s => s.Moneda).OrderBy(g => g.Key, StringComparer.Ordinal)
                .Select(g => new TotalSaldo(g.Key, g.Sum(s => s.Saldo), g.Where(s => s.Dias < 0).Sum(s => s.Saldo))).ToList();
            return new Saldos(proximos, totales);
        }

        /// <summary>Nulo si la fila no identifica el documento (una API anterior) o el tipo no se conoce.</summary>
        public static EnlacesSaldo? Enlaces(SaldoPendiente saldo)
        {
            var (documento, compra) = saldo.Tipo switch
            {
                "Factura" => ("Facturas", false),
                "Nota de débito" => ("NotasDebito", false),
                "Factura de compra" => ("FacturasCompra", true),
                "Nota de débito de compra" => ("NotasDebitoCompra", true),
                _ => ("", false)
            };
            if (documento == "" || saldo.Entry <= 0) return null;

            var pago = compra ? "PagosEfectuados" : "PagosRecibidos";
            var parametro = compra ? "facturaCompraEntry" : "facturaEntry";
            return new EnlacesSaldo(documento, $"/{documento}?abrir={saldo.Entry}",
                pago, $"/{pago}/Crear?codigoSn={Uri.EscapeDataString(saldo.CodigoSn)}&{parametro}={saldo.Entry}");
        }

        public static IReadOnlyList<ArticuloVendido> TopArticulos(JsonElement filas) =>
            Filas(filas).Select(f => new ArticuloVendido(Texto(f, "articulo"), Texto(f, "nombreArticulo"), Numero(f, "cantidad"), Numero(f, "ventaNeta"))).ToList();

        public static string PlazoSaldo(int dias) => dias switch
        {
            -1 => "Vencido hace 1 día",
            < 0 => $"Vencido hace {-dias} días",
            0 => "Vence hoy",
            1 => "Vence en 1 día",
            _ => $"Vence en {dias} días"
        };

        private static IEnumerable<JsonElement> Filas(JsonElement resultado) =>
            resultado.ValueKind == JsonValueKind.Object && resultado.TryGetProperty("filas", out var filas) && filas.ValueKind == JsonValueKind.Array
                ? filas.EnumerateArray()
                : Enumerable.Empty<JsonElement>();

        private static string Texto(JsonElement fila, string campo) =>
            fila.TryGetProperty(campo, out var v) && v.ValueKind == JsonValueKind.String ? v.GetString() ?? "" : "";

        private static decimal Numero(JsonElement fila, string campo) =>
            fila.TryGetProperty(campo, out var v) && v.ValueKind == JsonValueKind.Number ? v.GetDecimal() : 0m;

        // «2027-03-31» y «2027-03-31T00:00:00» llegan según la columna.
        private static DateOnly Fecha(JsonElement fila, string campo)
        {
            var texto = Texto(fila, campo);
            return texto.Length >= 10 && DateOnly.TryParseExact(texto[..10], "yyyy-MM-dd", CultureInfo.InvariantCulture, DateTimeStyles.None, out var f)
                ? f : DateOnly.MinValue;
        }
    }
}
