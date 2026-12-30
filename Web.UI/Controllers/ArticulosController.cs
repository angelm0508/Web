using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Mvc.Rendering;
using System.Linq;
using Web.ApiClient.Clientes;
using Web.ApiClient.Dtos;
using Web.ApiClient.Dtos.Articulo;
using Web.UI.Authorization;

namespace Web.UI.Controllers
{
    [Authorize]
    public class ArticulosController : Controller
    {
        private readonly IArticuloApiClient _articulos;
        private readonly IFabricanteArticuloApiClient _fabricantes;
        private readonly IGrupoArticuloApiClient _grupos;
        private readonly IGrupoUnidadMedidaArticuloApiClient _gruposMedida;
        private readonly INumeracionDocumentoDetApiClient _series;
        private readonly INumeracionDocumentoApiClient _numeraciones;
        private readonly IAlmacenApiClient _almacenes;

        // CodigoObj de NumeracionDocumento que identifica a "Artículos" como tipo de objeto.
        private const string CodigoObjArticulo = "2";
        private const string SubTipoDocArticulo = "--";

        public ArticulosController(
            IArticuloApiClient articulos,
            IFabricanteArticuloApiClient fabricantes,
            IGrupoArticuloApiClient grupos,
            IGrupoUnidadMedidaArticuloApiClient gruposMedida,
            INumeracionDocumentoDetApiClient series,
            INumeracionDocumentoApiClient numeraciones,
            IAlmacenApiClient almacenes)
        {
            _articulos = articulos;
            _fabricantes = fabricantes;
            _grupos = grupos;
            _gruposMedida = gruposMedida;
            _series = series;
            _numeraciones = numeraciones;
            _almacenes = almacenes;
        }

        [RequierePermiso("Articulos", Accion.Ver)]
        public IActionResult Index() => View();

        [HttpGet]
        [RequierePermiso("Articulos", Accion.Ver)]
        public async Task<IActionResult> ObtenerTodos()
        {
            var respuesta = await _articulos.ObtenerTodoAsync();
            return Json(respuesta);
        }

        [HttpGet]
        [RequierePermiso("Articulos", Accion.Agregar)]
        public async Task<IActionResult> Crear()
        {
            await CargarDropdownsAsync();
            var series = await _series.ObtenerPorDocumentoAsync(CodigoObjArticulo);
            ViewBag.SeriesArticulo = (series.Dato ?? []).Where(s => s.SubTipoDoc == SubTipoDocArticulo);
            // Serie por defecto configurada en el encabezado de la numeración de Artículos (si no hay, el formulario usa "Manual").
            var encabezado = await _numeraciones.ObtenerAsync(CodigoObjArticulo);
            ViewBag.SerieDefectoArticulo = encabezado.Resultado ? encabezado.Dato?.SerieDfct : null;
            return View(new ArticuloCrearDTO { Activo = "S", ArticuloCompra = "S", ArticuloVenta = "S", ArticuloInventario = "S", NoApliDesc = "N", GestNoSerie = "N", GestLote = "N", GestPorAlmacen = "N", MostrarEnPos = "N" });
        }

        /// <summary>
        /// Vista previa del código que recibiría el próximo artículo de una serie (prefijo + número siguiente con ceros + sufijo).
        /// Solo consulta: el consecutivo avanza al guardar, y el código definitivo lo asigna la API en ese momento.
        /// </summary>
        [HttpGet]
        [RequierePermiso("Articulos", Accion.Agregar)]
        public async Task<IActionResult> CodigoSiguiente(int serie)
        {
            var respuesta = await _series.GenerarCodigoAsync(serie);
            return Json(respuesta);
        }

        [HttpGet]
        [RequierePermiso("Articulos", Accion.Actualizar)]
        public async Task<IActionResult> FormularioEditar(string codigo)
        {
            var respuesta = await _articulos.ObtenerAsync(codigo);
            if (!respuesta.Resultado || respuesta.Dato is null)
                return NotFound();

            await CargarDropdownsAsync();
            ViewBag.EsEdicion = true;

            var serieInfo = await _series.ObtenerAsync(respuesta.Dato.Serie);
            ViewBag.NombreSerieActual = serieInfo.Resultado ? serieInfo.Dato?.NombreSerie : null;

            var grupos = await _grupos.ObtenerTodoAsync();
            ViewBag.NombreGrupoActual = grupos.Dato?.FirstOrDefault(g => g.Codigo == respuesta.Dato.CodigoGrupo)?.Nombre;

            // Aviso real (no decorativo): se calcula igual que la alerta de "stock bajo" del Dashboard.
            ViewBag.EsBajoMinimo = respuesta.Dato.Minimo is > 0 && (respuesta.Dato.CantDisponible ?? 0) < respuesta.Dato.Minimo.Value;

            var dto = new ArticuloCrearDTO
            {
                Codigo = codigo,
                Nombre = respuesta.Dato.Nombre,
                CodigoGrupo = respuesta.Dato.CodigoGrupo,
                CodigoGrpUnidadMedida = respuesta.Dato.CodigoGrpUnidadMedida,
                FabricanteEntry = respuesta.Dato.FabricanteEntry,
                Activo = respuesta.Dato.Activo,
                ArticuloCompra = respuesta.Dato.ArticuloCompra,
                ArticuloVenta = respuesta.Dato.ArticuloVenta,
                ArticuloInventario = respuesta.Dato.ArticuloInventario,
                PrecioUnitario = respuesta.Dato.PrecioUnitario,
                PrecioCompra = respuesta.Dato.PrecioCompra,
                CantDisponible = respuesta.Dato.CantDisponible,
                CantConfirmada = respuesta.Dato.CantConfirmada,
                CantPedida = respuesta.Dato.CantPedida,
                AlmacenDefecto = respuesta.Dato.AlmacenDefecto,
                NoApliDesc = respuesta.Dato.NoApliDesc,
                GestNoSerie = respuesta.Dato.GestNoSerie,
                GestLote = respuesta.Dato.GestLote,
                GestPorAlmacen = respuesta.Dato.GestPorAlmacen,
                Minimo = respuesta.Dato.Minimo,
                Maximo = respuesta.Dato.Maximo,
                Comentarios = respuesta.Dato.Comentarios,
                CodigoBarras = respuesta.Dato.CodigoBarras,
                MostrarEnPos = respuesta.Dato.MostrarEnPos,
                Serie = respuesta.Dato.Serie
            };

            return PartialView("_Form", dto);
        }

        [HttpPost]
        [ValidateAntiForgeryToken]
        [RequierePermiso("Articulos", Accion.Agregar)]
        public async Task<IActionResult> Crear([FromBody] ArticuloCrearDTO dto)
        {
            if (!ModelState.IsValid)
            {
                var errores = ModelState
                                .SelectMany(x => x.Value.Errors)
                                .Select(e => new ErrorValidacion
                                {
                                    Campo = e.ErrorMessage,
                                    Mensaje = e.ErrorMessage
                                })
                                .ToList();

                return BadRequest(new Respuesta<string>
                {
                    Dato = errores.ToString(),
                    Resultado= false,
                    Mensaje = "Se encontraron errores de validación",
                    Errores = errores
                });
            }

            dto.MostrarEnPos ??= "N";
            var respuesta = await _articulos.InsertarAsync(dto);
            // "respuesta.Dato" ya es el código real (para series no manuales, el que calculó la
            // API al momento de registrar -- no el de la vista previa mostrada antes de guardar).
            return Json(new { respuesta.Resultado, respuesta.Mensaje, codigo = respuesta.Dato });
        }

        [HttpPost]
        [ValidateAntiForgeryToken]
        [RequierePermiso("Articulos", Accion.Actualizar)]
        public async Task<IActionResult> Editar(string codigo, [FromBody] ArticuloCrearDTO dto)
        {
            // La serie no se edita desde este formulario (solo se muestra a modo informativo) --
            // se conserva el valor actual del artículo en vez de confiar en lo que llegue.
            var actual = await _articulos.ObtenerAsync(codigo);
            if (!actual.Resultado || actual.Dato is null)
                return NotFound(actual);

            var actualizar = new ArticuloActualizarDTO
            {
                Codigo = codigo,
                Serie = actual.Dato.Serie,
                Nombre = dto.Nombre,
                CodigoGrupo = dto.CodigoGrupo,
                CodigoGrpUnidadMedida = dto.CodigoGrpUnidadMedida,
                FabricanteEntry = dto.FabricanteEntry,
                Activo = dto.Activo,
                ArticuloCompra = dto.ArticuloCompra,
                ArticuloVenta = dto.ArticuloVenta,
                ArticuloInventario = dto.ArticuloInventario,
                PrecioUnitario = dto.PrecioUnitario,
                PrecioCompra = dto.PrecioCompra,
                CantDisponible = dto.CantDisponible,
                CantConfirmada = dto.CantConfirmada,
                CantPedida = dto.CantPedida,
                AlmacenDefecto = dto.AlmacenDefecto,
                NoApliDesc = dto.NoApliDesc,
                GestNoSerie = dto.GestNoSerie,
                GestLote = dto.GestLote ?? actual.Dato.GestLote,
                GestPorAlmacen = dto.GestPorAlmacen,
                Minimo = dto.Minimo,
                Maximo = dto.Maximo,
                Comentarios = dto.Comentarios,
                // El PUT reemplaza todas las columnas: el código de barras viaja siempre (vacío = lo borra el usuario) y,
                // si el cuerpo no trae «Mostrar en el POS», se conserva el valor actual en vez de reiniciarlo a "N".
                CodigoBarras = dto.CodigoBarras,
                MostrarEnPos = dto.MostrarEnPos ?? actual.Dato.MostrarEnPos
            };

            var respuesta = await _articulos.ActualizarAsync(codigo, actualizar);
            return Json(respuesta);
        }

        [HttpPost]
        [ValidateAntiForgeryToken]
        [RequierePermiso("Articulos", Accion.Eliminar)]
        public async Task<IActionResult> Eliminar(string codigo)
        {
            var respuesta = await _articulos.EliminarAsync(codigo);
            return Json(respuesta);
        }

        [HttpGet]
        [RequierePermiso("Articulos", Accion.Ver)]
        public async Task<IActionResult> Almacenes(string codigo)
        {
            var respuesta = await _articulos.ObtenerAlmacenesAsync(codigo);
            return Json(respuesta);
        }

        // Filas de stock por almacén para un artículo nuevo (aún sin existencias ni configuración).
        [HttpGet]
        [RequierePermiso("Articulos", Accion.Agregar)]
        public async Task<IActionResult> AlmacenesNuevo()
        {
            var almacenes = await _almacenes.ObtenerTodoAsync();
            if (!almacenes.Resultado)
                return Json(new Respuesta<IEnumerable<ArticuloAlmacenDTO>> { Resultado = false, Mensaje = almacenes.Mensaje });

            var filas = (almacenes.Dato ?? [])
                .Where(a => a.Activo == "S")
                .OrderBy(a => a.Codigo, StringComparer.Ordinal)
                .Select(a => new ArticuloAlmacenDTO
                {
                    CodAlmacen = a.Codigo,
                    NombreAlmacen = a.Nombre ?? a.Codigo,
                    Bloqueado = false,
                    EnStock = 0,
                    Comprometido = 0,
                    Pedido = 0,
                    Disponible = 0,
                    Minimo = null,
                    Maximo = null,
                    NivelNecesario = null,
                    Estado = "OK"
                })
                .ToList();

            return Json(new Respuesta<IEnumerable<ArticuloAlmacenDTO>> { Dato = filas, Resultado = true, Mensaje = almacenes.Mensaje });
        }

        [HttpPost]
        [ValidateAntiForgeryToken]
        [RequierePermiso("Articulos", Accion.Actualizar)]
        public async Task<IActionResult> GuardarAlmacenes(string codigo, [FromBody] List<ArticuloAlmacenGuardarDTO> filas)
        {
            // Un cuerpo ilegible (p. ej. un número fuera de rango) llega como null: no es «borrar todo». Solo [] limpia la configuración.
            if (filas is null)
                return Json(new Respuesta<bool> { Resultado = false, Mensaje = "Los datos de inventario por almacén no son válidos." });

            var respuesta = await _articulos.GuardarAlmacenesAsync(codigo, filas);
            return Json(respuesta);
        }

        [HttpGet]
        [RequierePermiso("Articulos", Accion.Ver)]
        public async Task<IActionResult> BuscarAlmacenes(string texto)
        {
            var respuesta = string.IsNullOrEmpty(texto)
                ? await _almacenes.ObtenerTodoAsync()
                : await _almacenes.ObtenerContenganNombreAsync(texto);
            return Json(respuesta);
        }

        [HttpGet]
        [RequierePermiso("Articulos", Accion.Ver)]
        public async Task<IActionResult> ObtenerAlmacenPorCodigo(string codigo)
        {
            var respuesta = await _almacenes.ObtenerAsync(codigo);
            return Json(respuesta);
        }

        private async Task CargarDropdownsAsync()
        {
            var fabricantes = await _fabricantes.ObtenerTodoAsync();
            var grupos = await _grupos.ObtenerTodoAsync();
            var gruposMedida = await _gruposMedida.ObtenerTodoAsync();

            ViewBag.Fabricantes = new SelectList(fabricantes.Dato ?? [], "Entry", "Nombre");
            ViewBag.Grupos = new SelectList(grupos.Dato ?? [], "Codigo", "Nombre");
            ViewBag.GruposMedida = new SelectList(gruposMedida.Dato ?? [], "Entry", "Nombre");
        }
    }
}
