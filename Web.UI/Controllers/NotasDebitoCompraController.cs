using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Mvc.Rendering;
using System.Linq;
using Web.ApiClient.Clientes;
using Web.ApiClient.Dtos.NotaDebitoCompra;
using Web.UI.Authorization;

namespace Web.UI.Controllers
{
    [Authorize]
    public class NotasDebitoCompraController : Controller
    {
        private readonly INotaDebitoCompraApiClient _notas;
        private readonly ISocioNegocioApiClient _socios;
        private readonly IMonedaApiClient _monedas;
        private readonly IArticuloApiClient _articulos;
        private readonly IAlmacenApiClient _almacenes;
        private readonly IImpuestoApiClient _impuestos;
        private readonly INumeracionDocumentoDetApiClient _series;
        private readonly INumeracionDocumentoApiClient _numeracion;
        private readonly ISaldoFacturaCompraApiClient _saldos;
        private readonly ICondicionPagoApiClient _condiciones;

        // ---- Constantes propias del documento (en la nota de debito de proveedor cambian estas lineas) ----
        // CodigoObj y SubTipoDoc de NumeracionDocumento que identifican a "Notas de debito de proveedor":
        // la nota comparte objeto con la factura de compra (13) y se distingue por el subtipo DN.
        private const string CodigoObjNotaDebitoCompra = "13";
        private const string SubTipoDocNotaDebitoCompra = "DN";
        private const string TipoSocio = "P";
        // ---- fin de constantes ----

        public NotasDebitoCompraController(
            INotaDebitoCompraApiClient notas,
            ISocioNegocioApiClient socios,
            IMonedaApiClient monedas,
            IArticuloApiClient articulos,
            IAlmacenApiClient almacenes,
            IImpuestoApiClient impuestos,
            INumeracionDocumentoDetApiClient series,
            INumeracionDocumentoApiClient numeracion,
            ISaldoFacturaCompraApiClient saldos,
            ICondicionPagoApiClient condiciones)
        {
            _notas = notas;
            _socios = socios;
            _monedas = monedas;
            _articulos = articulos;
            _almacenes = almacenes;
            _impuestos = impuestos;
            _series = series;
            _numeracion = numeracion;
            _saldos = saldos;
            _condiciones = condiciones;
        }

        [RequierePermiso("NotasDebitoCompra", Accion.Ver)]
        public IActionResult Index() => View();

        [HttpGet]
        [RequierePermiso("NotasDebitoCompra", Accion.Ver)]
        public async Task<IActionResult> ObtenerTodos()
        {
            var respuesta = await _notas.ObtenerTodoAsync();
            if (respuesta.Resultado && respuesta.Dato is not null)
            {
                // Saldo y estado de pago de todo el listado en una sola llamada; si falla, el listado sale sin esas columnas.
                var lista = respuesta.Dato.ToList();
                var saldos = await _saldos.ObtenerSaldosNotasDebitoCompraAsync(lista.Select(f => f.Entry));
                if (saldos.Resultado && saldos.Dato is not null)
                {
                    var porEntry = saldos.Dato.ToDictionary(s => s.FacturaCompraEntry);
                    foreach (var f in lista)
                    {
                        if (!porEntry.TryGetValue(f.Entry, out var s)) continue;
                        f.Pagado = s.Pagado;
                        f.Saldo = s.Saldo;
                        f.EstadoPago = s.Estado;
                    }
                }
                respuesta.Dato = lista;
            }
            return Json(respuesta);
        }

        [HttpGet]
        [RequierePermiso("NotasDebitoCompra", Accion.Agregar)]
        public async Task<IActionResult> FormularioCrear()
        {
            await CargarDropdownsAsync();
            var series = await _series.ObtenerPorDocumentoAsync(CodigoObjNotaDebitoCompra);
            ViewBag.SeriesNotaDebitoCompra = (series.Dato ?? []).Where(s => s.SubTipoDoc == SubTipoDocNotaDebitoCompra);

            // Serie preseleccionada: la configurada como "por defecto" para este objeto en la pantalla
            // "Numeración de documentos" (NumeracionDocumento.SerieDfct).
            var numeraciones = await _numeracion.ObtenerTodoAsync();
            var numeracionActual = (numeraciones.Dato ?? []).FirstOrDefault(n => n.CodigoObj == CodigoObjNotaDebitoCompra && n.SubTipoDoc == SubTipoDocNotaDebitoCompra);
            ViewBag.SerieDefecto = numeracionActual?.SerieDfct;

            ViewBag.EsEdicion = false;
            ViewBag.CondicionesPago = await CondicionesPagoDocumento.ObtenerParaFormularioAsync(_condiciones, null);
            var hoy = DateTime.Today;
            return PartialView("_Form", new NotaDebitoCompraCrearDTO
            {
                EstadoDoc = "A",
                TipoObjeto = CodigoObjNotaDebitoCompra,
                DocType = "I",
                FechaDoc = hoy,
                FechaEmision = hoy,
                PrctjeDesc = 0,
                BaseTipo = -1
            });
        }

        [HttpGet]
        [RequierePermiso("NotasDebitoCompra", Accion.Ver)]
        public async Task<IActionResult> FormularioEditar(int entry)
        {
            var respuesta = await _notas.ObtenerAsync(entry);
            if (!respuesta.Resultado || respuesta.Dato is null)
                return NotFound();

            await CargarDropdownsAsync();
            ViewBag.EsEdicion = true;
            ViewBag.EntryActual = entry;

            var serieInfo = await _series.ObtenerAsync(respuesta.Dato.Serie);
            ViewBag.NombreSerieActual = serieInfo.Resultado ? serieInfo.Dato?.NombreSerie : null;

            var dto = new NotaDebitoCompraCrearDTO
            {
                NumDoc = respuesta.Dato.NumDoc,
                Serie = respuesta.Dato.Serie,
                Cancelado = respuesta.Dato.Cancelado,
                EstadoDoc = respuesta.Dato.Cancelado == "S" ? "C" : respuesta.Dato.EstadoDoc,
                TipoObjeto = respuesta.Dato.TipoObjeto,
                DocType = respuesta.Dato.DocType,
                FechaDoc = respuesta.Dato.FechaDoc,
                FechaEmision = respuesta.Dato.FechaEmision,
                CodigoSn = respuesta.Dato.CodigoSn,
                NombreSn = respuesta.Dato.NombreSn,
                Direccion = respuesta.Dato.Direccion,
                Nit = respuesta.Dato.Nit,
                CodigoEmpleado = respuesta.Dato.CodigoEmpleado,
                NombreEmpleado = respuesta.Dato.NombreEmpleado,
                CodSucursal = respuesta.Dato.CodSucursal,
                NombreSucursal = respuesta.Dato.NombreSucursal,
                MonedaDoc = respuesta.Dato.MonedaDoc,
                BaseTipo = respuesta.Dato.BaseTipo,
                BaseEntry = respuesta.Dato.BaseEntry,
                PrctjeImpuesto = respuesta.Dato.PrctjeImpuesto,
                TotalImp = respuesta.Dato.TotalImp,
                PrctjeDesc = respuesta.Dato.PrctjeDesc,
                TotalDesc = respuesta.Dato.TotalDesc,
                TotalBruto = respuesta.Dato.TotalBruto,
                TotalDoc = respuesta.Dato.TotalDoc,
                Comentario = respuesta.Dato.Comentario,
                CondicionPago = respuesta.Dato.CondicionPago,
                Direcciones = respuesta.Dato.Direcciones
            };

            // En edición la condición y el vencimiento solo se muestran (los fijó el servidor al crear el documento).
            ViewBag.CondicionesPago = await CondicionesPagoDocumento.ObtenerParaFormularioAsync(_condiciones, dto.CondicionPago);
            ViewBag.FechaVencimientoActual = respuesta.Dato.FechaVencimiento ?? respuesta.Dato.FechaDoc;

            return PartialView("_Form", dto);
        }

        [HttpPost]
        [ValidateAntiForgeryToken]
        [RequierePermiso("NotasDebitoCompra", Accion.Agregar)]
        public async Task<IActionResult> Crear([FromBody] NotaDebitoCompraCrearDTO dto)
        {
            var respuesta = await _notas.InsertarAsync(dto);
            if (!respuesta.Resultado)
                return Json(respuesta);

            var creado = await _notas.ObtenerAsync(respuesta.Dato);
            return Json(new { respuesta.Resultado, respuesta.Mensaje, dato = respuesta.Dato, numDoc = creado.Dato?.NumDoc });
        }

        [HttpPost]
        [ValidateAntiForgeryToken]
        [RequierePermiso("NotasDebitoCompra", Accion.Actualizar)]
        public async Task<IActionResult> Editar(int entry, [FromBody] NotaDebitoCompraCrearDTO dto)
        {
            // Cancelar un documento es una actualización, pero requiere además el permiso Eliminar.
            if (dto.Cancelado == "S" && !User.TienePermiso("NotasDebitoCompra", Accion.Eliminar))
                return Json(new { resultado = false, mensaje = "No tienes permiso para cancelar documentos." });

            var actual = await _notas.ObtenerAsync(entry);
            if (!actual.Resultado || actual.Dato is null)
                return NotFound(actual);

            var actualizar = new NotaDebitoCompraActualizarDTO
            {
                NumDoc = actual.Dato.NumDoc,
                Serie = actual.Dato.Serie,
                Cancelado = dto.Cancelado,
                Comentario = dto.Comentario
            };

            var respuesta = await _notas.ActualizarAsync(entry, actualizar);
            return Json(respuesta);
        }

        [HttpPost]
        [ValidateAntiForgeryToken]
        [RequierePermiso("NotasDebitoCompra", Accion.Eliminar)]
        public async Task<IActionResult> Eliminar(int entry)
        {
            var respuesta = await _notas.EliminarAsync(entry);
            return Json(respuesta);
        }

        [HttpGet]
        [RequierePermiso("NotasDebitoCompra", Accion.Ver)]
        public async Task<IActionResult> ObtenerDetalle(int entry)
        {
            var respuesta = await _notas.ObtenerLineasAsync(entry);
            return Json(respuesta);
        }

        [HttpGet]
        [RequierePermiso("NotasDebitoCompra", Accion.Ver)]
        public async Task<IActionResult> BuscarSocios(string texto)
        {
            var respuesta = string.IsNullOrEmpty(texto)
                ? await _socios.ObtenerTodoAsync(TipoSocio)
                : await _socios.ObtenerContenganNombreAsync(texto, TipoSocio);
            return Json(respuesta);
        }

        [HttpGet]
        [RequierePermiso("NotasDebitoCompra", Accion.Ver)]
        public async Task<IActionResult> BuscarArticulos(string texto)
        {
            var respuesta = string.IsNullOrEmpty(texto)
                ? await _articulos.ObtenerTodoAsync()
                : await _articulos.ObtenerContenganNombreAsync(texto);
            return Json(respuesta);
        }

        [HttpGet]
        [RequierePermiso("NotasDebitoCompra", Accion.Ver)]
        public async Task<IActionResult> BuscarArticulosPorCodigo(string texto)
        {
            var respuesta = string.IsNullOrEmpty(texto)
                ? await _articulos.ObtenerTodoAsync()
                : await _articulos.ObtenerContenganCodigoAsync(texto);
            return Json(respuesta);
        }

        [HttpGet]
        [RequierePermiso("NotasDebitoCompra", Accion.Ver)]
        public async Task<IActionResult> BuscarAlmacenes(string texto, string? sucursal)
        {
            var respuesta = string.IsNullOrEmpty(texto)
                ? await _almacenes.ObtenerTodoAsync()
                : await _almacenes.ObtenerContenganNombreAsync(texto);
            return Json(FiltroSucursal.Almacenes(respuesta, sucursal));
        }

        [HttpGet]
        [RequierePermiso("NotasDebitoCompra", Accion.Ver)]
        public async Task<IActionResult> ObtenerAlmacenPorCodigo(string codigo)
        {
            var respuesta = await _almacenes.ObtenerAsync(codigo);
            return Json(respuesta);
        }

        [HttpGet]
        [RequierePermiso("NotasDebitoCompra", Accion.Ver)]
        public async Task<IActionResult> BuscarImpuestos(string texto)
        {
            var respuesta = string.IsNullOrEmpty(texto)
                ? await _impuestos.ObtenerTodoAsync()
                : await _impuestos.ObtenerContenganNombreAsync(texto);
            return Json(respuesta);
        }

        [HttpGet]
        [RequierePermiso("NotasDebitoCompra", Accion.Ver)]
        public async Task<IActionResult> ObtenerImpuestoPorCodigo(string codigo)
        {
            var respuesta = await _impuestos.ObtenerAsync(codigo);
            return Json(respuesta);
        }

        [HttpGet]
        [RequierePermiso("NotasDebitoCompra", Accion.Agregar)]
        public async Task<IActionResult> BuscarFacturasBase(string codigoSn)
        {
            var respuesta = await _notas.ObtenerFacturasCompraBaseAsync(codigoSn ?? string.Empty);
            return Json(respuesta);
        }

        [HttpGet]
        [RequierePermiso("NotasDebitoCompra", Accion.Agregar)]
        public async Task<IActionResult> ObtenerFacturaBase(int entry)
        {
            var respuesta = await _notas.ObtenerFacturaCompraBaseAsync(entry);
            return Json(respuesta);
        }

        private async Task CargarDropdownsAsync()
        {
            // Socio de negocio, Articulo, Almacen e Impuesto no se cargan como lista completa: el buscador
            // con autocompletado los consulta bajo demanda. Moneda es un <select> normal.
            var monedas = await _monedas.ObtenerTodoAsync();
            ViewBag.Monedas = new SelectList(monedas.Dato ?? [], "Codigo", "Nombre");
        }
    }
}
