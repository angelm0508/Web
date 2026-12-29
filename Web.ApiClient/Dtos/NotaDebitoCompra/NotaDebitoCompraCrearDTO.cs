using Web.ApiClient.Dtos.DireccionDocumento;
using System.ComponentModel.DataAnnotations;

namespace Web.ApiClient.Dtos.NotaDebitoCompra
{
    public class NotaDebitoCompraCrearDTO
    {
        // Requerido solo cuando la serie elegida es "Manual": para series autogeneradas el
        // servidor calcula el siguiente numero (ver NotaDebitoCompraDomain.InsertarAsync).
        public int? NumDoc { get; set; }

        [Required(ErrorMessage = "{0} campo no debe de estar vacio.")]
        public int Serie { get; set; }

        public string? Cancelado { get; set; }
        public string? NumManual { get; set; }
        public string? Imprimido { get; set; }
        public string? EstadoDoc { get; set; }
        public string? TipoObjeto { get; set; }
        /// <summary>Tipo de nota: "I" = por artículos (mueve inventario), "S" = por concepto. Obligatorio al crear.</summary>
        public string? DocType { get; set; }
        public DateTime? FechaDoc { get; set; }
        public DateTime? FechaEmision { get; set; }
        public DateTime? FechaCancelado { get; set; }
        public string? CodigoSn { get; set; }
        public string? NombreSn { get; set; }
        public string? Direccion { get; set; }
        public string? Nit { get; set; }
        /// <summary>Empleado del documento (opcional); debe estar activo. Solo al crear: el cambio posterior va por api/DocumentoEmpleado.</summary>
        public string? CodigoEmpleado { get; set; }
        /// <summary>Solo para mostrar el empleado guardado en el formulario; la API lo ignora.</summary>
        public string? NombreEmpleado { get; set; }
        /// <summary>Sucursal del documento (opcional al crear: la serie o la sucursal activa única la resuelven). Fija después de guardar.</summary>
        public string? CodSucursal { get; set; }
        /// <summary>Solo para mostrar la sucursal guardada en el formulario; la API lo ignora.</summary>
        public string? NombreSucursal { get; set; }
        public string? MonedaDoc { get; set; }
        public int? BaseTipo { get; set; }
        public int? BaseEntry { get; set; }
        public decimal? PrctjeImpuesto { get; set; }
        public decimal? TotalImp { get; set; }
        public decimal? PrctjeDesc { get; set; }
        public decimal? TotalDesc { get; set; }
        public decimal? TotalBruto { get; set; }
        public decimal? TotalDoc { get; set; }
        public string? Comentario { get; set; }
        /// <summary>Condición de pago; si se omite, la API usa la del socio de negocio o Contado.</summary>
        public string? CondicionPago { get; set; }

        /// <summary>Fecha de vencimiento (solo el día) editable al crear; si se omite, la API la calcula (fecha del documento + días de la condición). No puede ser anterior a la fecha del documento. No se envía al editar.</summary>
        public DateTime? FechaVencimiento { get; set; }

        /// <summary>Lineas del documento (artículos o conceptos según DocType): se registran junto con el encabezado y no se pueden modificar despues.</summary>
        public List<NotaDebitoCompraDetalleCrearDTO> Lineas { get; set; } = new();
        public DireccionesDocumentoDTO? Direcciones { get; set; }
    }
}
