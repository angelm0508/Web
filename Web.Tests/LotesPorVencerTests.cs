using Web.ApiClient.Dtos.Lote;
using Web.UI.Models.Home;
using Xunit;

namespace Web.Tests;

public class LotesPorVencerTests
{
    private static LoteDTO Lote(string codigo, int? dias, string? aviso, decimal existencia = 1) => new()
    {
        CodLote = codigo,
        FechaVencimiento = dias is null ? null : new DateTime(2027, 1, 1).AddDays(dias.Value),
        DiasParaVencer = dias,
        AvisoVencimiento = aviso,
        Existencia = existencia
    };

    [Fact]
    public void Solo_vencidos_y_por_vencer_con_existencia_del_mas_antiguo_al_mas_lejano()
    {
        var lotes = new[]
        {
            Lote("LEJOS", 200, null),
            Lote("PRONTO", 10, "POR_VENCER"),
            Lote("SIN-SALDO", 5, "POR_VENCER", 0),
            Lote("NEGATIVO", 5, "POR_VENCER", -2),
            Lote("VENCIDO", -5, "VENCIDO"),
            Lote("SIN-FECHA", null, null)
        };

        var filas = LotesPorVencer.Seleccionar(lotes);

        Assert.Equal(new[] { "VENCIDO", "PRONTO" }, filas.Select(l => l.CodLote));
    }

    [Fact]
    public void Muestra_como_maximo_ocho()
    {
        var lotes = Enumerable.Range(1, 12).Reverse().Select(i => Lote($"L{i:00}", i, "POR_VENCER"));

        var filas = LotesPorVencer.Seleccionar(lotes);

        Assert.Equal(8, filas.Count);
        Assert.Equal("L01", filas[0].CodLote);
        Assert.Equal("L08", filas[7].CodLote);
    }

    [Theory]
    [InlineData("VENCIDO", -5, "Vencido")]
    [InlineData("POR_VENCER", 0, "Hoy")]
    [InlineData("POR_VENCER", 1, "1 día")]
    [InlineData("POR_VENCER", 10, "10 días")]
    public void Plazo_de_cada_fila(string aviso, int dias, string esperado) =>
        Assert.Equal(esperado, TextosVencimiento.Plazo(aviso, dias));
}
