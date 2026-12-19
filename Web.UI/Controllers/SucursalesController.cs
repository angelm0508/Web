using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Mvc.Rendering;
using Web.ApiClient.Clientes;
using Web.ApiClient.Dtos.Sucursal;
using Web.UI.Authorization;

namespace Web.UI.Controllers
{
    [Authorize]
    public class SucursalesController : Controller
    {
        private readonly ISucursalApiClient _sucursales;
        private readonly IPaisApiClient _paises;
        private readonly IDepartamentoApiClient _departamentos;
        private readonly IMunicipioApiClient _municipios;

        public SucursalesController(
            ISucursalApiClient sucursales,
            IPaisApiClient paises,
            IDepartamentoApiClient departamentos,
            IMunicipioApiClient municipios)
        {
            _sucursales = sucursales;
            _paises = paises;
            _departamentos = departamentos;
            _municipios = municipios;
        }

        [RequierePermiso("Sucursales", Accion.Ver)]
        public IActionResult Index() => View();

        [HttpGet]
        [RequierePermiso("Sucursales", Accion.Ver)]
        public async Task<IActionResult> ObtenerTodos()
        {
            var respuesta = await _sucursales.ObtenerTodoAsync();
            return Json(respuesta);
        }

        // Sin RequierePermiso, como en la API: lo usan los formularios de documentos para elegir la sucursal.
        [HttpGet]
        public async Task<IActionResult> Selector() => Json(await _sucursales.ObtenerSelectorAsync());

        [HttpGet]
        [RequierePermiso("Sucursales", Accion.Agregar)]
        public async Task<IActionResult> FormularioCrear()
        {
            await CargarUbicacionesAsync();
            ViewBag.EsEdicion = false;
            return PartialView("_Form", new SucursalCrearDTO { Activa = "S" });
        }

        [HttpGet]
        [RequierePermiso("Sucursales", Accion.Actualizar)]
        public async Task<IActionResult> FormularioEditar(string codigo)
        {
            var respuesta = await _sucursales.ObtenerAsync(codigo);
            if (!respuesta.Resultado || respuesta.Dato is null)
                return NotFound();

            await CargarUbicacionesAsync();
            ViewBag.EsEdicion = true;

            var dto = new SucursalCrearDTO
            {
                Codigo = respuesta.Dato.Codigo,
                Nombre = respuesta.Dato.Nombre,
                Activa = respuesta.Dato.Activa,
                Calle = respuesta.Dato.Calle,
                CodigoPostal = respuesta.Dato.CodigoPostal,
                Pais = respuesta.Dato.Pais,
                Departamento = respuesta.Dato.Departamento,
                Municipio = respuesta.Dato.Municipio,
                Telefono = respuesta.Dato.Telefono
            };

            return PartialView("_Form", dto);
        }

        [HttpPost]
        [ValidateAntiForgeryToken]
        [RequierePermiso("Sucursales", Accion.Agregar)]
        public async Task<IActionResult> Crear([FromBody] SucursalCrearDTO dto)
        {
            var respuesta = await _sucursales.InsertarAsync(dto);
            return Json(respuesta);
        }

        [HttpPost]
        [ValidateAntiForgeryToken]
        [RequierePermiso("Sucursales", Accion.Actualizar)]
        public async Task<IActionResult> Editar(string codigo, [FromBody] SucursalCrearDTO dto)
        {
            var actualizar = new SucursalActualizarDTO
            {
                Nombre = dto.Nombre,
                Activa = dto.Activa,
                Calle = dto.Calle,
                CodigoPostal = dto.CodigoPostal,
                Pais = dto.Pais,
                Departamento = dto.Departamento,
                Municipio = dto.Municipio,
                Telefono = dto.Telefono
            };

            var respuesta = await _sucursales.ActualizarAsync(codigo, actualizar);
            return Json(respuesta);
        }

        [HttpPost]
        [ValidateAntiForgeryToken]
        [RequierePermiso("Sucursales", Accion.Eliminar)]
        public async Task<IActionResult> Eliminar(string codigo)
        {
            var respuesta = await _sucursales.EliminarAsync(codigo);
            return Json(respuesta);
        }

        private async Task CargarUbicacionesAsync()
        {
            var paises = await _paises.ObtenerTodoAsync();
            var departamentos = await _departamentos.ObtenerTodoAsync();
            var municipios = await _municipios.ObtenerTodoAsync();

            // País se renderiza server-side como <select>; Departamento y Municipio dependen en cascada,
            // así que se pasan las listas completas (catálogos pequeños) y el JS las filtra en el navegador.
            ViewBag.Paises = new SelectList(paises.Dato ?? [], "Codigo", "Nombre");
            ViewBag.Departamentos = departamentos.Dato ?? [];
            ViewBag.Municipios = municipios.Dato ?? [];
        }
    }
}
