using Web.ApiClient.Dtos.DireccionDocumento;
using Web.UI.Models;
using Xunit;

namespace Web.Tests;

public class DireccionesDocumentoDtoTests
{
    private const string Prefijo = "Web.ApiClient.Dtos.";

    private static void TieneDirecciones(string nombre, bool esperado)
    {
        var tipo = typeof(DireccionesDocumentoDTO).Assembly.GetType(Prefijo + nombre, throwOnError: true)!;
        var propiedad = tipo.GetProperty("Direcciones");
        Assert.Equal(esperado ? typeof(DireccionesDocumentoDTO) : null, propiedad?.PropertyType);
    }

    [Theory]
    [InlineData("Cotizacion")]
    [InlineData("Pedido")]
    [InlineData("Entrega")]
    [InlineData("Factura")]
    [InlineData("NotaCredito")]
    [InlineData("NotaDebito")]
    [InlineData("PedidoCompra")]
    [InlineData("EntregaCompra")]
    [InlineData("FacturaCompra")]
    [InlineData("NotaCreditoCompra")]
    [InlineData("NotaDebitoCompra")]
    public void LecturaYCreacion_LlevanDirecciones(string documento)
    {
        TieneDirecciones($"{documento}.{documento}DTO", true);
        TieneDirecciones($"{documento}.{documento}CrearDTO", true);
        // Solo los documentos editables mandan direcciones al actualizar.
        TieneDirecciones($"{documento}.{documento}ActualizarDTO", documento is "Cotizacion" or "Pedido" or "PedidoCompra");
    }

    [Theory]
    [InlineData("DocumentoBase.DocumentoBaseCabeceraDTO")]
    [InlineData("NotaCredito.NotaCreditoFacturaBaseDTO")]
    [InlineData("NotaDebito.NotaDebitoFacturaBaseDTO")]
    [InlineData("NotaCreditoCompra.NotaCreditoCompraFacturaBaseDTO")]
    [InlineData("NotaDebitoCompra.NotaDebitoCompraFacturaBaseDTO")]
    public void BorradorYFacturaBase_LlevanDirecciones(string nombre) => TieneDirecciones(nombre, true);

    [Fact]
    public void Modelo_PorDefecto_NoEsDeCompraNiNuevo()
    {
        var vm = new DireccionesDocumentoVm(null, null, false, null);

        Assert.False(vm.Compra);
        Assert.False(vm.Nuevo);
    }
}
