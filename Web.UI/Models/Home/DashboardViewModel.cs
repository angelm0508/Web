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

        /// <summary>Filas del cuadro «Lotes por vencer»; vacía si no hay nada que avisar o no se pudieron leer.</summary>
        public IReadOnlyList<Web.ApiClient.Dtos.Lote.LoteDTO> LotesPorVencer { get; set; } = Array.Empty<Web.ApiClient.Dtos.Lote.LoteDTO>();
    }

    /// <summary>Qué lotes entran en el cuadro del inicio: vencidos o por vencer con existencia, del más antiguo al más lejano.</summary>
    public static class LotesPorVencer
    {
        public const int Maximo = 8;

        public static IReadOnlyList<Web.ApiClient.Dtos.Lote.LoteDTO> Seleccionar(IEnumerable<Web.ApiClient.Dtos.Lote.LoteDTO> lotes) =>
            lotes.Where(l => l.AvisoVencimiento != null && l.Existencia > 0)
                .OrderBy(l => l.FechaVencimiento)
                .Take(Maximo)
                .ToList();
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

        /// <summary>Cuánto le queda a un lote: la columna «Plazo» del cuadro del inicio.</summary>
        public static string Plazo(string? aviso, int? dias) => (aviso, dias) switch
        {
            ("VENCIDO", _) => "Vencido",
            (_, 0) => "Hoy",
            (_, 1) => "1 día",
            _ => $"{dias} días"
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
