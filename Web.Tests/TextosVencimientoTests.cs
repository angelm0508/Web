using Web.UI.Models.Home;
using Xunit;

namespace Web.Tests;

public class TextosVencimientoTests
{
    [Theory]
    [InlineData(1, "1 vencido")]
    [InlineData(2, "2 vencidos")]
    public void Vencidos_concuerda_en_numero(int cantidad, string esperado) =>
        Assert.Equal(esperado, TextosVencimiento.Vencidos(cantidad));

    [Theory]
    [InlineData(0, "3 por vencer hoy")]
    [InlineData(1, "3 por vencer en 1 día")]
    [InlineData(30, "3 por vencer en 30 días")]
    public void PorVencer_concuerda_con_los_dias(int dias, string esperado) =>
        Assert.Equal(esperado, TextosVencimiento.PorVencer(3, dias));
}
