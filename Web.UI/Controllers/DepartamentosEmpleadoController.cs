using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Web.ApiClient.Clientes;
using Web.ApiClient.Dtos;
using Web.ApiClient.Dtos.DepartamentoEmpleado;
using Web.UI.Authorization;

namespace Web.UI.Controllers
{
    /// <summary>Departamentos de empleados (Administración): catálogo que se asigna a cada empleado.</summary>
    [Authorize]
    public class DepartamentosEmpleadoController : Controller
    {
        private readonly IDepartamentoEmpleadoApiClient _departamentos;

        public DepartamentosEmpleadoController(IDepartamentoEmpleadoApiClient departamentos)
        {
            _departamentos = departamentos;
        }

        [RequierePermiso("DepartamentosEmpleado", Accion.Ver)]
        public IActionResult Index() => View();

        [HttpGet]
        [RequierePermiso("DepartamentosEmpleado", Accion.Ver)]
        public async Task<IActionResult> ObtenerTodos()
        {
            var respuesta = await _departamentos.ObtenerTodoAsync();
            return Json(respuesta);
        }

        [HttpGet]
        [RequierePermiso("DepartamentosEmpleado", Accion.Agregar)]
        public IActionResult FormularioCrear()
        {
            ViewBag.EsEdicion = false;
            return PartialView("_Form", new DepartamentoEmpleadoDTO());
        }

        [HttpGet]
        [RequierePermiso("DepartamentosEmpleado", Accion.Actualizar)]
        public async Task<IActionResult> FormularioEditar(int entry)
        {
            var respuesta = await _departamentos.ObtenerAsync(entry);
            if (!respuesta.Resultado || respuesta.Dato is null)
                return NotFound();

            ViewBag.EsEdicion = true;
            return PartialView("_Form", respuesta.Dato);
        }

        [HttpPost]
        [ValidateAntiForgeryToken]
        [RequierePermiso("DepartamentosEmpleado", Accion.Agregar)]
        public async Task<IActionResult> Crear([FromBody] DepartamentoEmpleadoCrearDTO dto)
        {
            if (dto is null)
                return Json(new Respuesta<int> { Resultado = false, Mensaje = "Los datos del departamento son obligatorios." });

            var respuesta = await _departamentos.InsertarAsync(dto);
            return Json(respuesta);
        }

        [HttpPost]
        [ValidateAntiForgeryToken]
        [RequierePermiso("DepartamentosEmpleado", Accion.Actualizar)]
        public async Task<IActionResult> Editar(int entry, [FromBody] DepartamentoEmpleadoActualizarDTO dto)
        {
            if (dto is null)
                return Json(new Respuesta<bool> { Resultado = false, Mensaje = "Los datos del departamento son obligatorios." });

            var respuesta = await _departamentos.ActualizarAsync(entry, dto);

            // Un PUT idéntico (sin cambios) puede llegar como rechazo con mensaje vacío: no es un error.
            if (!respuesta.Resultado && string.IsNullOrWhiteSpace(respuesta.Mensaje))
                return Json(new Respuesta<bool> { Resultado = true, Dato = false, Mensaje = "Sin cambios." });

            return Json(respuesta);
        }

        // Eliminación física: la API la rechaza (con mensaje) si algún empleado usa el departamento.
        [HttpPost]
        [ValidateAntiForgeryToken]
        [RequierePermiso("DepartamentosEmpleado", Accion.Eliminar)]
        public async Task<IActionResult> Eliminar(int entry)
        {
            var respuesta = await _departamentos.EliminarAsync(entry);
            return Json(respuesta);
        }
    }
}
