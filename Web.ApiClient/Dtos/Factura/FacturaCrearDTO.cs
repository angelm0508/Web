using Web.ApiClient.Dtos.DireccionDocumento;
using System.ComponentModel.DataAnnotations;
using Web.ApiClient.Dtos.FacturaDetalle;

namespace Web.ApiClient.Dtos.Factura
{
    public class FacturaCrearDTO
    {
        // Requerido solo para series "Manual" -- para series autogeneradas la API calcula el
        // siguiente número al registrar el factura, así que aquí no puede ser obligatorio.
        public int? NumDoc { get; set; }

        [Required(ErrorMessage = "{0} campo no debe de estar vacio.")]
        public int Serie { get; set; }

        public string? Cancelado { get; set; }
        public string? NumManual { get; set; }
        public string? Imprimido { get; set; }
        public string? EstadoDoc { get; set; }
        public string? EstadoInv { get; set; }
        public string? TipoObjeto { get; set; }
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
        public List<FacturaDetalleCrearDTO> Lineas { get; set; } = new();

        /// <summary>El usuario pide registrar la factura aunque supere el límite de crédito del cliente (requiere el permiso AutorizarExcesoCredito).</summary>
        public bool AutorizarExcesoCredito { get; set; }

        /// <summary>Monto cobrado al momento de facturar; se descuenta de lo que el control de crédito suma a la exposición. No puede exceder el total del documento. Nulo equivale a 0.</summary>
        public decimal? PagoInmediato { get; set; }
        public DireccionesDocumentoDTO? Direcciones { get; set; }
    }
}
