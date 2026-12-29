using Web.ApiClient.Dtos.DireccionSocioNegocio;
using Web.UI.Models;
using Xunit;

namespace Web.Tests;

public class DireccionesDocumentoDatosTests
{
    [Fact]
    public void DeSocio_SoloDelSocio_OrdenadasPorTipoYLinea()
    {
        var origen = new[]
        {
            new DireccionSocioNegocioDTO { Direccion = "B", CodigoSn = "C1", TipoDireccion = "FAC", NumLinea = 2 },
            new DireccionSocioNegocioDTO { Direccion = "A", CodigoSn = "C1", TipoDireccion = "fac ", NumLinea = 1 },
            new DireccionSocioNegocioDTO { Direccion = "E", CodigoSn = "C1", TipoDireccion = "ENV" },
            new DireccionSocioNegocioDTO { Direccion = "X", CodigoSn = "C2", TipoDireccion = "ENV" }
        };

        var r = DireccionesDocumentoDatos.DeSocio(origen, "C1");

        Assert.Equal(new[] { "E", "A", "B" }, r.Select(d => d.Codigo));
        Assert.Equal(new[] { "ENV", "FAC", "FAC" }, r.Select(d => d.Tipo));
    }
}
