using System.Diagnostics;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Web.ApiClient.Clientes;
using Web.UI.Authorization;
using Web.UI.Models;
using Web.UI.Models.Home;

namespace Web.UI.Controllers
{
    [Authorize]
    public class HomeController : Controller
    {
        private readonly IArticuloApiClient _articulos;
        private readonly ISocioNegocioApiClient _sociosNegocio;
        private readonly ICotizacionApiClient _cotizaciones;
        private readonly ILoteApiClient _lotes;

        public HomeController(
            IArticuloApiClient articulos,
            ISocioNegocioApiClient sociosNegocio,
            ICotizacionApiClient cotizaciones,
            ILoteApiClient lotes)
        {
            _articulos = articulos;
            _sociosNegocio = sociosNegocio;
            _cotizaciones = cotizaciones;
            _lotes = lotes;
        }

        public async Task<IActionResult> Index()
        {
            var articulos = await _articulos.ObtenerTodoAsync();
            var sociosNegocio = await _sociosNegocio.ObtenerTodoAsync();
            var cotizaciones = await _cotizaciones.ObtenerTodoAsync();

            var listaArticulos = (articulos.Dato ?? Enumerable.Empty<Web.ApiClient.Dtos.Articulo.ArticuloDTO>()).ToList();
            var listaCotizaciones = (cotizaciones.Dato ?? Enumerable.Empty<Web.ApiClient.Dtos.Cotizacion.CotizacionDTO>()).ToList();

            // Stock bajo: artículos con mínimo configurado (> 0) cuya cantidad disponible no lo alcanza.
            var articulosStockBajo = listaArticulos
                .Where(a => a.Minimo is > 0 && (a.CantDisponible ?? 0) < a.Minimo.Value)
                .Select(a => new ArticuloStockBajoViewModel
                {
                    Codigo = a.Codigo,
                    Nombre = a.Nombre,
                    CantDisponible = a.CantDisponible,
                    Minimo = a.Minimo
                })
                .ToList();

            // Stock bajo por almacén: la API ya filtra (artículos de inventario con mínimo > 0 y en stock < mínimo)
            // y exige Articulos/Ver. El Home lo ve cualquier usuario autenticado, así que sin permiso (403), con la
            // API caída o sin datos el cliente devuelve Resultado = false y aquí queda una lista vacía, sin error.
            var almacenesBajoMinimo = await _articulos.ObtenerAlmacenesBajoMinimoAsync();
            var listaAlmacenesBajoMinimo = (almacenesBajoMinimo.Resultado
                    ? almacenesBajoMinimo.Dato ?? Enumerable.Empty<Web.ApiClient.Dtos.Articulo.AlmacenBajoMinimoDTO>()
                    : Enumerable.Empty<Web.ApiClient.Dtos.Articulo.AlmacenBajoMinimoDTO>())
                .Select(a => new AlmacenBajoMinimoViewModel
                {
                    CodArticulo = a.CodArticulo,
                    NombreArticulo = a.NombreArticulo,
                    CodAlmacen = a.CodAlmacen,
                    NombreAlmacen = a.NombreAlmacen,
                    EnStock = a.EnStock,
                    Minimo = a.Minimo
                })
                .ToList();

            // Top artículos por precio unitario (sustituto real de "top productos del mes" -- no
            // hay historial de ventas todavía para calcular el original).
            var topPrecio = listaArticulos
                .Where(a => a.PrecioUnitario is > 0)
                .OrderByDescending(a => a.PrecioUnitario)
                .Take(5)
                .ToList();
            var precioMaximo = topPrecio.Count > 0 ? topPrecio[0].PrecioUnitario!.Value : 0;
            var topArticulos = topPrecio
                .Select(a => new ArticuloTopViewModel
                {
                    Nombre = a.Nombre ?? a.Codigo,
                    Precio = a.PrecioUnitario!.Value,
                    PorcentajeBarra = precioMaximo > 0 ? (int)Math.Round(a.PrecioUnitario!.Value / precioMaximo * 100) : 0
                })
                .ToList();

            var ultimasCotizaciones = listaCotizaciones
                .OrderByDescending(c => c.Entry)
                .Take(5)
                .Select(c => new TransaccionRecienteViewModel
                {
                    NumDoc = c.NumDoc,
                    NombreSn = c.NombreSn ?? c.CodigoSn,
                    Estado = c.EstadoDoc,
                    Total = c.TotalDoc
                })
                .ToList();

            // El KPI cuenta artículos distintos: uno bajo el mínimo general y en un almacén, o en dos almacenes, cuenta una vez.
            var totalArticulosStockBajo = articulosStockBajo.Select(a => a.Codigo)
                .Concat(listaAlmacenesBajoMinimo.Select(a => a.CodArticulo))
                .Distinct()
                .Count();

            var vencimientos = await ObtenerVencimientosAsync();

            var modelo = new DashboardViewModel
            {
                NombreUsuario = User.Identity?.Name ?? string.Empty,
                TotalArticulos = listaArticulos.Count,
                TotalSociosNegocio = sociosNegocio.Dato?.Count() ?? 0,
                TotalCotizaciones = listaCotizaciones.Count,
                TotalArticulosStockBajo = totalArticulosStockBajo,
                TopArticulosPorPrecio = topArticulos,
                UltimasCotizaciones = ultimasCotizaciones,
                ArticulosStockBajo = articulosStockBajo,
                AlmacenesBajoMinimo = listaAlmacenesBajoMinimo,
                Vencimientos = vencimientos,
                // Solo se piden los lotes si la tarjeta tiene algo que avisar (ya comprobó el permiso Lotes/Ver).
                LotesPorVencer = vencimientos is null ? Array.Empty<Web.ApiClient.Dtos.Lote.LoteDTO>() : await ObtenerLotesPorVencerAsync()
            };

            return View(modelo);
        }

        // Tarjeta de vencimientos: solo con Lotes/Ver y si hay algo que avisar. Un fallo aquí nunca tumba el inicio.
        private async Task<Web.ApiClient.Dtos.Lote.LoteResumenVencimientoDTO?> ObtenerVencimientosAsync()
        {
            if (!User.TienePermiso("Lotes", Accion.Ver))
                return null;
            try
            {
                var respuesta = await _lotes.ResumenAsync();
                return respuesta.Resultado && respuesta.Dato is { } r && r.Vencidos + r.PorVencer > 0 ? r : null;
            }
            catch (Exception)
            {
                return null;
            }
        }

        // Un fallo aquí deja el inicio sin el cuadro, nunca lo tumba.
        private async Task<IReadOnlyList<Web.ApiClient.Dtos.Lote.LoteDTO>> ObtenerLotesPorVencerAsync()
        {
            try
            {
                var respuesta = await _lotes.ListarAsync(null, null, null, false, true);
                if (respuesta.Resultado && respuesta.Dato is { } lotes)
                    return LotesPorVencer.Seleccionar(lotes);
            }
            catch (Exception)
            {
            }
            return Array.Empty<Web.ApiClient.Dtos.Lote.LoteDTO>();
        }

        [AllowAnonymous]
        [PermiteCambioPassword]
        [ResponseCache(Duration = 0, Location = ResponseCacheLocation.None, NoStore = true)]
        public IActionResult Error()
        {
            return View(new ErrorViewModel { RequestId = Activity.Current?.Id ?? HttpContext.TraceIdentifier });
        }
    }
}
