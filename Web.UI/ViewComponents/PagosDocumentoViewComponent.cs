using Microsoft.AspNetCore.Mvc;
using Web.ApiClient.Clientes;
using Web.ApiClient.Dtos.PagoDeDocumento;
using Web.UI.Authorization;

namespace Web.UI.ViewComponents
{
    /// <summary>Lo que muestra el cuadro. Pagos nulo: no se pudieron cargar. Saldo nulo: no se conoce.</summary>
    public sealed record PagosDocumentoModelo(string UrlPagos, IReadOnlyList<PagoDeDocumentoDTO>? Pagos, decimal? Saldo);

    /// <summary>Cuadro «Pagos» de una factura ya guardada, de venta o de compra, con la flecha hacia cada pago.
    /// Solo lo ve quien puede ver pagos recibidos (ventas) o efectuados (compras).</summary>
    public class PagosDocumentoViewComponent : ViewComponent
    {
        private readonly IPagoRecibidoApiClient _recibidos;
        private readonly IPagoEfectuadoApiClient _efectuados;
        private readonly ISaldoFacturaApiClient _saldos;
        private readonly ISaldoFacturaCompraApiClient _saldosCompra;

        public PagosDocumentoViewComponent(IPagoRecibidoApiClient recibidos, IPagoEfectuadoApiClient efectuados,
            ISaldoFacturaApiClient saldos, ISaldoFacturaCompraApiClient saldosCompra)
        {
            _recibidos = recibidos;
            _efectuados = efectuados;
            _saldos = saldos;
            _saldosCompra = saldosCompra;
        }

        public async Task<IViewComponentResult> InvokeAsync(bool compra, int entry)
        {
            if (!UserClaimsPrincipal.TienePermiso(compra ? "PagosEfectuados" : "PagosRecibidos", Accion.Ver))
                return Content(string.Empty);

            // Un fallo aquí no debe impedir abrir la factura.
            IReadOnlyList<PagoDeDocumentoDTO>? pagos = null;
            decimal? saldo = null;
            try
            {
                var respuesta = compra ? await _efectuados.ObtenerPorFacturaAsync(entry) : await _recibidos.ObtenerPorFacturaAsync(entry);
                if (respuesta.Resultado)
                    pagos = respuesta.Dato?.ToList() ?? [];

                saldo = compra
                    ? (await _saldosCompra.ObtenerSaldosFacturasCompraAsync(new[] { entry })).Dato?.FirstOrDefault()?.Saldo
                    : (await _saldos.ObtenerSaldosFacturasAsync(new[] { entry })).Dato?.FirstOrDefault()?.Saldo;
            }
            catch (Exception)
            {
                // Se muestra lo que se haya podido leer.
            }

            return View(new PagosDocumentoModelo(compra ? "/PagosEfectuados" : "/PagosRecibidos", pagos, saldo));
        }
    }
}
