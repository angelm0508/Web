namespace Web.UI.Models.Home
{
    public class DashboardViewModel
    {
        public string NombreUsuario { get; set; } = string.Empty;

        public int TotalArticulos { get; set; }
        public int TotalSociosNegocio { get; set; }
        public int TotalCotizaciones { get; set; }
        public int TotalArticulosStockBajo { get; set; }

        public List<ArticuloTopViewModel> TopArticulosPorPrecio { get; set; } = new();
        public List<TransaccionRecienteViewModel> UltimasCotizaciones { get; set; } = new();
        public List<ArticuloStockBajoViewModel> ArticulosStockBajo { get; set; } = new();
        public List<AlmacenBajoMinimoViewModel> AlmacenesBajoMinimo { get; set; } = new();

        /// <summary>Lotes vencidos o por vencer; nulo si no hay nada que avisar o el usuario no puede verlo.</summary>
        public Web.ApiClient.Dtos.Lote.LoteResumenVencimientoDTO? Vencimientos { get; set; }
    }

    /// <summary>Textos de la tarjeta de vencimientos, con su singular y plural.</summary>
    public static class TextosVencimiento
    {
        public static string Vencidos(int cantidad) => $"{cantidad} {(cantidad == 1 ? "vencido" : "vencidos")}";

        public static string PorVencer(int cantidad, int dias) => dias switch
        {
            0 => $"{cantidad} por vencer hoy",
            1 => $"{cantidad} por vencer en 1 día",
            _ => $"{cantidad} por vencer en {dias} días"
        };
    }

    public class ArticuloTopViewModel
    {
        public string Nombre { get; set; } = string.Empty;
        public decimal Precio { get; set; }
        public int PorcentajeBarra { get; set; }
    }

    public class TransaccionRecienteViewModel
    {
        public int NumDoc { get; set; }
        public string? NombreSn { get; set; }
        public string? Estado { get; set; }
        public decimal? Total { get; set; }
    }

    public class ArticuloStockBajoViewModel
    {
        public string Codigo { get; set; } = string.Empty;
        public string? Nombre { get; set; }
        public decimal? CantDisponible { get; set; }
        public decimal? Minimo { get; set; }
    }

    /// <summary>Artículo cuyo stock en un almacén concreto está por debajo del mínimo configurado para ese almacén.</summary>
    public class AlmacenBajoMinimoViewModel
    {
        public string CodArticulo { get; set; } = string.Empty;
        public string? NombreArticulo { get; set; }
        public string CodAlmacen { get; set; } = string.Empty;
        public string? NombreAlmacen { get; set; }
        public decimal EnStock { get; set; }
        public decimal Minimo { get; set; }
    }
}
