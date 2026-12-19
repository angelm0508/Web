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

        public string Campo => Tipo switch { "articulo" => "#detArtCodTexto", "almacen" => "#detCodAlmacenTexto", _ => "#detCodigoImpuestoTexto" };

        public string CampoOculto => Tipo switch { "articulo" => "#detCodArticulo", "almacen" => "#detCodAlmacen", _ => "#detCodigoImpuesto" };

        public string Etiqueta => Tipo switch { "articulo" => "Lista de artículos", "almacen" => "Lista de almacenes", _ => "Lista de impuestos" };
    }
}
