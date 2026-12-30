using System.Text.Json;
using Web.UI.Models.Home;
using Xunit;

namespace Web.Tests;

public class CalculoTableroTests
{
    private static readonly DateOnly Hoy = new(2027, 3, 31);

    private static JsonElement Filas(string filas) => JsonDocument.Parse($$"""{"filas":[{{filas}}]}""").RootElement;

    [Theory]
    [InlineData("hoy", "2027-03-31", "2027-03-31", "2027-03-30", "2027-03-30")]
    [InlineData("7", "2027-03-25", "2027-03-31", "2027-03-18", "2027-03-24")]
    [InlineData("mes", "2027-03-01", "2027-03-31", "2027-02-01", "2027-02-28")]
    public void Rango_de_cada_periodo(string periodo, string desde, string hasta, string antDesde, string antHasta)
    {
        var r = CalculoTablero.Rango(periodo, Hoy);

        Assert.Equal((DateOnly.Parse(desde), DateOnly.Parse(hasta), DateOnly.Parse(antDesde), DateOnly.Parse(antHasta)),
            (r.Desde, r.Hasta, r.AnteriorDesde, r.AnteriorHasta));
    }

    [Fact]
    public void El_mes_se_compara_contra_los_mismos_dias_del_mes_anterior()
    {
        var r = CalculoTablero.Rango("mes", new DateOnly(2027, 3, 10));

        Assert.Equal((new DateOnly(2027, 2, 1), new DateOnly(2027, 2, 10)), (r.AnteriorDesde, r.AnteriorHasta));
    }

    [Theory]
    [InlineData(null)]
    [InlineData("cualquiera")]
    public void Sin_periodo_valido_es_hoy(string? periodo) => Assert.Equal("hoy", CalculoTablero.Rango(periodo, Hoy).Periodo);

    [Fact]
    public void Ventas_suma_el_periodo_compara_con_el_anterior_y_promedia_las_facturas()
    {
        var dias = Filas("""
            {"periodo":"2027-03-31","moneda":"QTZ","ventaNeta":300,"utilidad":90},
            {"periodo":"2027-03-30","moneda":"QTZ","ventaNeta":200,"utilidad":50}
            """);
        var documentos = Filas("""
            {"fecha":"2027-03-31T00:00:00","tipo":"Factura","moneda":"QTZ","total":224,"impuesto":24},
            {"fecha":"2027-03-31T15:00:00","tipo":"Factura","moneda":"QTZ","total":112,"impuesto":12},
            {"fecha":"2027-03-31T00:00:00","tipo":"Nota de crédito","moneda":"QTZ","total":-50,"impuesto":0},
            {"fecha":"2027-03-30T00:00:00","tipo":"Factura","moneda":"QTZ","total":999,"impuesto":0}
            """);

        var v = Assert.Single(CalculoTablero.Ventas(dias, documentos, CalculoTablero.Rango("hoy", Hoy)));

        Assert.Equal((300m, 200m, 90m, 2, 150m), (v.Venta, v.Anterior, v.Utilidad, v.Facturas, v.Promedio));
        Assert.Equal(50m, v.Cambio);
    }

    [Fact]
    public void Sin_venta_anterior_no_hay_porcentaje_y_sin_movimiento_queda_en_cero()
    {
        var v = Assert.Single(CalculoTablero.Ventas(Filas(""), Filas(""), CalculoTablero.Rango("hoy", Hoy)));

        Assert.Equal((0m, 0m, 0, 0m), (v.Venta, v.Utilidad, v.Facturas, v.Promedio));
        Assert.Null(v.Cambio);
    }

    [Fact]
    public void Cada_moneda_va_por_separado()
    {
        var dias = Filas("""
            {"periodo":"2027-03-31","moneda":"USD","ventaNeta":10,"utilidad":1},
            {"periodo":"2027-03-31","moneda":"QTZ","ventaNeta":300,"utilidad":90}
            """);

        var v = CalculoTablero.Ventas(dias, Filas(""), CalculoTablero.Rango("hoy", Hoy));

        Assert.Equal(new[] { "QTZ", "USD" }, v.Select(x => x.Moneda));
    }

    [Fact]
    public void Grafica_con_30_dias_consecutivos_de_la_moneda_principal()
    {
        var dias = Filas("""
            {"periodo":"2027-03-31","moneda":"QTZ","ventaNeta":300},
            {"periodo":"2027-03-02","moneda":"QTZ","ventaNeta":150},
            {"periodo":"2027-03-01","moneda":"QTZ","ventaNeta":999},
            {"periodo":"2027-03-31","moneda":"USD","ventaNeta":10}
            """);

        var serie = CalculoTablero.Serie30Dias(dias, "QTZ", Hoy);

        Assert.Equal(30, serie.Count);
        Assert.Equal((new DateOnly(2027, 3, 2), 150m), (serie[0].Fecha, serie[0].Venta));
        Assert.Equal((Hoy, 300m), (serie[29].Fecha, serie[29].Venta));
        Assert.Equal(0m, serie[1].Venta);
    }

    [Fact]
    public void Cobrado_suma_los_pagos_del_periodo()
    {
        var pagos = Filas("""
            {"fecha":"2027-03-31T00:00:00","monto":100},
            {"fecha":"2027-03-31T00:00:00","monto":25},
            {"fecha":"2027-03-30T00:00:00","monto":7}
            """);

        Assert.Equal(125m, CalculoTablero.Cobrado(pagos, CalculoTablero.Rango("hoy", Hoy)));
    }

    [Fact]
    public void Saldos_lista_vencidos_y_por_vencer_en_7_dias_y_totaliza_todo()
    {
        var filas = Filas("""
            {"tipo":"Factura","numDoc":1,"nombreSn":"Ana","vencimiento":"2027-04-07T00:00:00","moneda":"QTZ","saldo":10},
            {"tipo":"Factura","numDoc":2,"nombreSn":"Beto","vencimiento":"2027-03-01T00:00:00","moneda":"QTZ","saldo":20},
            {"tipo":"Factura","numDoc":3,"nombreSn":"Caro","vencimiento":"2027-04-08T00:00:00","moneda":"QTZ","saldo":40},
            {"tipo":"Factura","numDoc":4,"nombreSn":"Dani","vencimiento":"2027-03-31T00:00:00","moneda":"QTZ","saldo":5}
            """);

        var saldos = CalculoTablero.Saldos(filas, Hoy);

        Assert.Equal(new[] { 2, 4, 1 }, saldos.Proximos.Select(p => p.NumDoc));
        Assert.Equal(new[] { -30, 0, 7 }, saldos.Proximos.Select(p => p.Dias));
        var total = Assert.Single(saldos.Totales);
        Assert.Equal((75m, 20m), (total.Total, total.Vencido));
    }

    [Theory]
    [InlineData("Factura", "Facturas", "PagosRecibidos", "/Facturas?abrir=9", "/PagosRecibidos/Crear?codigoSn=C%261&facturaEntry=9")]
    [InlineData("Nota de débito", "NotasDebito", "PagosRecibidos", "/NotasDebito?abrir=9", "/PagosRecibidos/Crear?codigoSn=C%261&facturaEntry=9")]
    [InlineData("Factura de compra", "FacturasCompra", "PagosEfectuados", "/FacturasCompra?abrir=9", "/PagosEfectuados/Crear?codigoSn=C%261&facturaCompraEntry=9")]
    [InlineData("Nota de débito de compra", "NotasDebitoCompra", "PagosEfectuados", "/NotasDebitoCompra?abrir=9", "/PagosEfectuados/Crear?codigoSn=C%261&facturaCompraEntry=9")]
    public void Enlaces_de_un_saldo(string tipo, string moduloDocumento, string moduloPago, string urlDocumento, string urlPago)
    {
        var filas = Filas($$"""{"entry":9,"codigoSn":"C&1","tipo":"{{tipo}}","numDoc":1,"vencimiento":"2027-03-31T00:00:00","saldo":1}""");

        var enlaces = CalculoTablero.Enlaces(CalculoTablero.Saldos(filas, Hoy).Proximos.Single());

        Assert.NotNull(enlaces);
        Assert.Equal((moduloDocumento, moduloPago, urlDocumento, urlPago),
            (enlaces.ModuloDocumento, enlaces.ModuloPago, enlaces.UrlDocumento, enlaces.UrlPago));
    }

    [Fact]
    public void Un_saldo_sin_identificador_no_tiene_enlaces()
    {
        var filas = Filas("""{"tipo":"Factura","numDoc":1,"vencimiento":"2027-03-31T00:00:00","saldo":1}""");

        Assert.Null(CalculoTablero.Enlaces(CalculoTablero.Saldos(filas, Hoy).Proximos.Single()));
    }

    [Fact]
    public void Saldos_muestra_como_maximo_ocho()
    {
        var filas = Filas(string.Join(",", Enumerable.Range(1, 12).Select(i =>
            $$"""{"numDoc":{{i}},"vencimiento":"2027-03-{{i:00}}T00:00:00","saldo":1}""")));

        Assert.Equal(8, CalculoTablero.Saldos(filas, Hoy).Proximos.Count);
    }

    [Theory]
    [InlineData(-3, "Vencido hace 3 días")]
    [InlineData(-1, "Vencido hace 1 día")]
    [InlineData(0, "Vence hoy")]
    [InlineData(1, "Vence en 1 día")]
    [InlineData(5, "Vence en 5 días")]
    public void Plazo_de_un_saldo(int dias, string esperado) => Assert.Equal(esperado, CalculoTablero.PlazoSaldo(dias));
}
