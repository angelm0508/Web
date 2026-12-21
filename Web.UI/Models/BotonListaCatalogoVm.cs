namespace Web.UI.Models
{
    /// <summary>Datos del botón de lista junto a Artículo, Almacén o Impuesto del detalle (parcial _BotonListaCatalogo).</summary>
    /// <param name="Tipo">"articulo", "almacen" o "impuesto": define la lista, el campo asociado y la acción del controlador que la alimenta.</param>
    /// <param name="Controlador">Nombre del controlador del documento (p. ej. "Facturas"): sus Buscar* aplican el mismo permiso que el autocompletar.</param>
    public record BotonListaCatalogoVm(string Tipo, string Controlador)
    {
        public string Accion => Tipo switch
        {
            "articulo" => "BuscarArticulosPorCodigo",
            "almacen" => "BuscarAlmacenes",
            "impuesto" => "BuscarImpuestos",
            _ => throw new ArgumentOutOfRangeException(nameof(Tipo), Tipo, "Tipo de lista desconocido.")
        };

        /// <summary>Selector del campo de texto, si no es el del panel de línea por defecto.</summary>
        public string? CampoTexto { get; init; }
        /// <summary>Selector del campo oculto con el código, si no es el del panel de línea por defecto.</summary>
        public string? CampoValor { get; init; }
        /// <summary>true = la lista de almacenes no se filtra por la sucursal del documento.</summary>
        public bool SinSucursal { get; init; }

        public string Campo => CampoTexto ?? Tipo switch { "articulo" => "#detArtCodTexto", "almacen" => "#detCodAlmacenTexto", _ => "#detCodigoImpuestoTexto" };

        public string CampoOculto => CampoValor ?? Tipo switch { "articulo" => "#detCodArticulo", "almacen" => "#detCodAlmacen", _ => "#detCodigoImpuesto" };

        public bool ConSucursal => Tipo == "almacen" && !SinSucursal;

        public string Etiqueta => Tipo switch { "articulo" => "Lista de artículos", "almacen" => "Lista de almacenes", _ => "Lista de impuestos" };
    }
}
