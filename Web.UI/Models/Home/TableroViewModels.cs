namespace Web.UI.Models.Home
{
    /// <summary>Ventas del inicio. <see cref="Error"/> = no se pudieron leer los reportes.</summary>
    public class TableroVentas
    {
        public bool Error { get; set; }
        public RangoTablero Rango { get; set; } = null!;
        public IReadOnlyList<VentasMoneda> PorMoneda { get; set; } = Array.Empty<VentasMoneda>();
        public IReadOnlyList<VentaDia> Grafica { get; set; } = Array.Empty<VentaDia>();
        public string MonedaGrafica { get; set; } = "";
        public IReadOnlyList<ArticuloVendido> TopArticulos { get; set; } = Array.Empty<ArticuloVendido>();
        /// <summary>Nulo si el usuario no puede ver los reportes de cobros.</summary>
        public decimal? Cobrado { get; set; }

        public bool VariasMonedas => PorMoneda.Count > 1;
    }

    /// <summary>Créditos de clientes y pagos a proveedores. Una parte nula = no se pudo leer.</summary>
    public class TableroCobros
    {
        public Saldos? PorCobrar { get; set; }
        public Saldos? PorPagar { get; set; }
    }
}
