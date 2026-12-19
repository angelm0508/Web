using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Mvc.Rendering;
using Web.ApiClient.Clientes;
using Web.ApiClient.Dtos.Almacen;
using Web.ApiClient.Dtos.Sucursal;
using Web.UI.Authorization;

namespace Web.UI.Controllers
{
    [Authorize]
    public class AlmacenesController : Controller
    {
        private readonly IAlmacenApiClient _almacenes;
        private readonly IPaisApiClient _paises;
        private readonly IDepartamentoApiClient _departamentos;
        private readonly IMunicipioApiClient _municipios;
        private readonly ISucursalApiClient _sucursales;

        public AlmacenesController(
            IAlmacenApiClient almacenes,
            IPaisApiClient paises,
            IDepartamentoApiClient departamentos,
            IMunicipioApiClient municipios,
            ISucursalApiClient sucursales)
        {
            _almacenes = almacenes;
            _paises = paises;
            _departamentos = departamentos;
            _municipios = municipios;
            _sucursales = sucursales;
        }

        [RequierePermiso("Almacenes", Accion.Ver)]
        public async Task<IActionResult> Index()
        {
            // La columna Sucursal solo se muestra cuando el negocio tiene más de una sucursal activa.
            ViewBag.MuestraSucursal = (await ObtenerSucursalesActivasAsync()).Count > 1;
            return View();
        }

        [HttpGet]
        [RequierePermiso("Almacenes", Accion.Ver)]
        public async Task<IActionResult> ObtenerTodos()
        {
            var respuesta = await _almacenes.ObtenerTodoAsync();
            return Json(respuesta);
        }

        [HttpGet]
        [RequierePermiso("Almacenes", Accion.Agregar)]
        public async Task<IActionResult> FormularioCrear()
        {
            await CargarUbicacionesAsync();
            ViewBag.EsEdicion = false;
            var nuevo = new AlmacenCrearDTO { Activo = "S" };
            await CargarSucursalesAsync(nuevo, null);
            return PartialView("_Form", nuevo);
        }

        [HttpGet]
        [RequierePermiso("Almacenes", Accion.Actualizar)]
        public async Task<IActionResult> FormularioEditar(string codigo)
        {
            var respuesta = await _almacenes.ObtenerAsync(codigo);
            if (!respuesta.Resultado || respuesta.Dato is null)
                return NotFound();

            await CargarUbicacionesAsync();
            ViewBag.EsEdicion = true;

            var dto = new AlmacenCrearDTO
            {
                Codigo = codigo,
                Nombre = respuesta.Dato.Nombre,
                Activo = respuesta.Dato.Activo,
                Calle = respuesta.Dato.Calle,
                CodigoPostal = respuesta.Dato.CodigoPostal,
                Pais = respuesta.Dato.Pais,
                Municipio = respuesta.Dato.Municipio,
                Departamento = respuesta.Dato.Departamento,
                CodSucursal = respuesta.Dato.CodSucursal
            };
            await CargarSucursalesAsync(dto, respuesta.Dato.NombreSucursal);

            return PartialView("_Form", dto);
        }

        [HttpPost]
        [ValidateAntiForgeryToken]
        [RequierePermiso("Almacenes", Accion.Agregar)]
        public async Task<IActionResult> Crear([FromBody] AlmacenCrearDTO dto)
        {
            var respuesta = await _almacenes.InsertarAsync(dto);
            return Json(respuesta);
        }

        [HttpPost]
        [ValidateAntiForgeryToken]
        [RequierePermiso("Almacenes", Accion.Actualizar)]
        public async Task<IActionResult> Editar(string codigo, [FromBody] AlmacenCrearDTO dto)
        {
            // Bloqueado ya no se edita desde este formulario -- se conserva el valor actual.
            var actual = await _almacenes.ObtenerAsync(codigo);
            if (!actual.Resultado || actual.Dato is null)
                return NotFound(actual);

            var actualizar = new AlmacenActualizarDTO
            {
                Nombre = dto.Nombre,
                Activo = dto.Activo,
                Calle = dto.Calle,
                CodigoPostal = dto.CodigoPostal,
                Pais = dto.Pais,
                Municipio = dto.Municipio,
                Departamento = dto.Departamento,
                CodSucursal = dto.CodSucursal,
                Bloqueado = actual.Dato.Bloqueado
            };

            var respuesta = await _almacenes.ActualizarAsync(codigo, actualizar);
            return Json(respuesta);
        }

        [HttpPost]
        [ValidateAntiForgeryToken]
        [RequierePermiso("Almacenes", Accion.Eliminar)]
        public async Task<IActionResult> Eliminar(string codigo)
        {
            var respuesta = await _almacenes.EliminarAsync(codigo);
            return Json(respuesta);
        }

        private async Task<List<SucursalSelectorDTO>> ObtenerSucursalesActivasAsync()
        {
            var respuesta = await _sucursales.ObtenerSelectorAsync();
            return respuesta.Resultado && respuesta.Dato is not null
                ? respuesta.Dato.ToList()
                : new List<SucursalSelectorDTO>();
        }

        /// <summary>
        /// Arma la lista de sucursales del formulario. Con una sola sucursal activa el formulario no muestra
        /// el selector: la sucursal viaja oculta y preseleccionada (ViewBag.SucursalUnica).
        /// </summary>
        private async Task CargarSucursalesAsync(AlmacenCrearDTO dto, string? nombreActual)
        {
            var sucursales = await ObtenerSucursalesActivasAsync();

            // La sucursal actual puede estar inactiva (el selector solo trae activas): se agrega para que
            // el formulario la conserve; el PUT de la API reemplaza la sucursal con lo que reciba.
            if (!string.IsNullOrEmpty(dto.CodSucursal) && sucursales.All(s => s.Codigo != dto.CodSucursal))
            {
                sucursales.Add(new SucursalSelectorDTO
                {
                    Codigo = dto.CodSucursal,
                    Nombre = $"{nombreActual ?? dto.CodSucursal} (inactiva)"
                });
            }

            if (sucursales.Count == 1 && string.IsNullOrEmpty(dto.CodSucursal))
                dto.CodSucursal = sucursales[0].Codigo;

            ViewBag.Sucursales = new SelectList(sucursales, "Codigo", "Nombre");
            ViewBag.SucursalUnica = sucursales.Count == 1;
        }

        private async Task CargarUbicacionesAsync()
        {
            var paises = await _paises.ObtenerTodoAsync();
            var departamentos = await _departamentos.ObtenerTodoAsync();
            var municipios = await _municipios.ObtenerTodoAsync();

            // País se puede renderizar server-side como <select> normal. Departamento y Municipio
            // dependen en cascada del país/departamento elegido, así que se pasan las listas
            // completas (son catálogos pequeños) para que el JS del formulario las filtre en el
            // navegador sin ida y vuelta al servidor por cada selección.
            ViewBag.Paises = new SelectList(paises.Dato ?? [], "Codigo", "Nombre");
            ViewBag.Departamentos = departamentos.Dato ?? [];
            ViewBag.Municipios = municipios.Dato ?? [];
        }
    }
}
