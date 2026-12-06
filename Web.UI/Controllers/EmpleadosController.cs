using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Mvc.Rendering;
using Web.ApiClient.Clientes;
using Web.ApiClient.Dtos;
using Web.ApiClient.Dtos.Empleado;
using Web.UI.Authorization;

namespace Web.UI.Controllers
{
    [Authorize]
    public class EmpleadosController : Controller
    {
        private readonly IEmpleadoApiClient _empleados;
        private readonly IDepartamentoEmpleadoApiClient _departamentosEmpleado;
        private readonly IUsuarioApiClient _usuarios;
        private readonly IPaisApiClient _paises;
        private readonly IDepartamentoApiClient _departamentos;
        private readonly IMunicipioApiClient _municipios;

        public EmpleadosController(
            IEmpleadoApiClient empleados,
            IDepartamentoEmpleadoApiClient departamentosEmpleado,
            IUsuarioApiClient usuarios,
            IPaisApiClient paises,
            IDepartamentoApiClient departamentos,
            IMunicipioApiClient municipios)
        {
            _empleados = empleados;
            _departamentosEmpleado = departamentosEmpleado;
            _usuarios = usuarios;
            _paises = paises;
            _departamentos = departamentos;
            _municipios = municipios;
        }

        [RequierePermiso("Empleados", Accion.Ver)]
        public IActionResult Index() => View();

        [HttpGet]
        [RequierePermiso("Empleados", Accion.Ver)]
        public async Task<IActionResult> ObtenerTodos()
        {
            var respuesta = await _empleados.ObtenerTodoAsync();
            return Json(respuesta);
        }

        // Para elegir un empleado en un documento o en un filtro: solo código y nombre. Cualquier usuario autenticado (como en la API).
        [HttpGet]
        public async Task<IActionResult> Selector(bool incluirInactivos = false)
        {
            var respuesta = await _empleados.SelectorAsync(incluirInactivos);
            return Json(respuesta);
        }

        // El empleado enlazado al usuario actual (Dato = null si no tiene). Cualquier usuario autenticado (como en la API).
        [HttpGet]
        public async Task<IActionResult> Actual()
        {
            var respuesta = await _empleados.ActualAsync();
            return Json(respuesta);
        }

        [HttpGet]
        [RequierePermiso("Empleados", Accion.Agregar)]
        public async Task<IActionResult> FormularioCrear()
        {
            var dto = new EmpleadoCrearDTO { Activo = "S" };
            var error = await PrepararFormularioAsync(dto, null, null);
            if (error is not null)
                return StatusCode(StatusCodes.Status502BadGateway, error);

            ViewBag.EsEdicion = false;
            return PartialView("_Form", dto);
        }

        [HttpGet]
        [RequierePermiso("Empleados", Accion.Actualizar)]
        public async Task<IActionResult> FormularioEditar(string codigo)
        {
            var respuesta = await _empleados.ObtenerAsync(codigo);
            if (!respuesta.Resultado || respuesta.Dato is null)
                return NotFound();

            var e = respuesta.Dato;
            var dto = new EmpleadoCrearDTO
            {
                Codigo = e.Codigo,
                Nombre = e.Nombre,
                SegundoNombre = e.SegundoNombre,
                Apellido = e.Apellido,
                Activo = e.Activo,
                Puesto = e.Puesto,
                EntryDepartamento = e.EntryDepartamento,
                TelefonoOficina = e.TelefonoOficina,
                TelefonoMovil = e.TelefonoMovil,
                TelefonoCasa = e.TelefonoCasa,
                Correo = e.Correo,
                TrabajoCalle = e.TrabajoCalle,
                TrabajoZona = e.TrabajoZona,
                TrabajoCodigoPostal = e.TrabajoCodigoPostal,
                TrabajoCodPais = e.TrabajoCodPais,
                TrabajoCodDepartamento = e.TrabajoCodDepartamento,
                TrabajoCodMunicipio = e.TrabajoCodMunicipio,
                CasaCalle = e.CasaCalle,
                CasaZona = e.CasaZona,
                CasaCodigoPostal = e.CasaCodigoPostal,
                CasaCodPais = e.CasaCodPais,
                CasaCodDepartamento = e.CasaCodDepartamento,
                CasaCodMunicipio = e.CasaCodMunicipio,
                FechaInicio = e.FechaInicio,
                Estado = e.Estado,
                UsuarioId = e.UsuarioId,
                Comentarios = e.Comentarios
            };

            var error = await PrepararFormularioAsync(dto, e.NombreDepartamento, e.CodigoUsuario);
            if (error is not null)
                return StatusCode(StatusCodes.Status502BadGateway, error);

            ViewBag.EsEdicion = true;
            return PartialView("_Form", dto);
        }

        [HttpPost]
        [ValidateAntiForgeryToken]
        [RequierePermiso("Empleados", Accion.Agregar)]
        public async Task<IActionResult> Crear([FromBody] EmpleadoCrearDTO dto)
        {
            if (dto is null)
                return Json(new Respuesta<bool> { Resultado = false, Mensaje = "Los datos del empleado son obligatorios." });

            var respuesta = await _empleados.InsertarAsync(dto);
            return Json(respuesta);
        }

        [HttpPost]
        [ValidateAntiForgeryToken]
        [RequierePermiso("Empleados", Accion.Actualizar)]
        public async Task<IActionResult> Editar(string codigo, [FromBody] EmpleadoCrearDTO dto)
        {
            if (dto is null)
                return Json(new Respuesta<bool> { Resultado = false, Mensaje = "Los datos del empleado son obligatorios." });

            var actualizar = new EmpleadoActualizarDTO
            {
                Nombre = dto.Nombre,
                SegundoNombre = dto.SegundoNombre,
                Apellido = dto.Apellido,
                Activo = dto.Activo,
                Puesto = dto.Puesto,
                EntryDepartamento = dto.EntryDepartamento,
                TelefonoOficina = dto.TelefonoOficina,
                TelefonoMovil = dto.TelefonoMovil,
                TelefonoCasa = dto.TelefonoCasa,
                Correo = dto.Correo,
                TrabajoCalle = dto.TrabajoCalle,
                TrabajoZona = dto.TrabajoZona,
                TrabajoCodigoPostal = dto.TrabajoCodigoPostal,
                TrabajoCodPais = dto.TrabajoCodPais,
                TrabajoCodDepartamento = dto.TrabajoCodDepartamento,
                TrabajoCodMunicipio = dto.TrabajoCodMunicipio,
                CasaCalle = dto.CasaCalle,
                CasaZona = dto.CasaZona,
                CasaCodigoPostal = dto.CasaCodigoPostal,
                CasaCodPais = dto.CasaCodPais,
                CasaCodDepartamento = dto.CasaCodDepartamento,
                CasaCodMunicipio = dto.CasaCodMunicipio,
                FechaInicio = dto.FechaInicio,
                Estado = dto.Estado,
                UsuarioId = dto.UsuarioId,
                Comentarios = dto.Comentarios
            };

            var respuesta = await _empleados.ActualizarAsync(codigo, actualizar);

            // Un PUT idéntico (sin cambios) la API lo responde 400 con mensaje vacío: no es un error.
            if (!respuesta.Resultado && string.IsNullOrWhiteSpace(respuesta.Mensaje))
                return Json(new Respuesta<bool> { Resultado = true, Dato = false, Mensaje = "Sin cambios." });

            return Json(respuesta);
        }

        // Eliminación física: la API la rechaza (con mensaje) si el empleado tiene documentos; entonces se marca como inactivo.
        [HttpPost]
        [ValidateAntiForgeryToken]
        [RequierePermiso("Empleados", Accion.Eliminar)]
        public async Task<IActionResult> Eliminar(string codigo)
        {
            var respuesta = await _empleados.EliminarAsync(codigo);
            return Json(respuesta);
        }

        /// <summary>
        /// Carga las listas del formulario (departamentos de empleados, usuarios, país/departamento/municipio). Devuelve el
        /// mensaje de error si faltan los catálogos de ubicación (sin ellos el guardado borraría la dirección guardada).
        /// </summary>
        private async Task<string?> PrepararFormularioAsync(EmpleadoCrearDTO dto, string? nombreDepartamentoActual, string? codigoUsuarioActual)
        {
            var paises = await _paises.ObtenerTodoAsync();
            var departamentos = await _departamentos.ObtenerTodoAsync();
            var municipios = await _municipios.ObtenerTodoAsync();
            if (!paises.Resultado || !departamentos.Resultado || !municipios.Resultado)
            {
                var mensaje = !paises.Resultado ? paises.Mensaje : !departamentos.Resultado ? departamentos.Mensaje : municipios.Mensaje;
                return string.IsNullOrWhiteSpace(mensaje) ? "No se pudieron cargar los catálogos de país, departamento y municipio." : mensaje;
            }

            ViewBag.Paises = new SelectList(paises.Dato ?? [], "Codigo", "Nombre");
            ViewBag.UbicDepartamentos = departamentos.Dato ?? [];
            ViewBag.UbicMunicipios = municipios.Dato ?? [];

            // Departamentos de empleados: si el usuario no puede verlos (o la consulta falla) la lista solo trae el actual,
            // para que guardar no lo borre.
            var items = new List<SelectListItem>();
            if (User.TienePermiso("DepartamentosEmpleado", Accion.Ver))
            {
                var lista = await _departamentosEmpleado.ObtenerTodoAsync();
                if (lista.Resultado && lista.Dato is not null)
                    items.AddRange(lista.Dato.OrderBy(d => d.Nombre).Select(d => new SelectListItem(d.Nombre, d.Entry.ToString())));
            }
            if (dto.EntryDepartamento is int actual && items.All(i => i.Value != actual.ToString()))
                items.Add(new SelectListItem(nombreDepartamentoActual ?? $"#{actual}", actual.ToString()));
            ViewBag.DepartamentosEmpleado = items;

            // Usuarios: solo con el módulo Usuarios (Ver). Sin él, o si la consulta falla, el campo se oculta en la vista y
            // el formulario conserva el usuario enlazado actual en un campo oculto.
            List<SelectListItem>? usuarios = null;
            if (User.TienePermiso("Usuarios", Accion.Ver))
            {
                var lista = await _usuarios.ObtenerTodoAsync();
                if (lista.Resultado && lista.Dato is not null)
                {
                    usuarios = lista.Dato
                        .OrderBy(u => u.Codigo)
                        .Select(u => new SelectListItem(string.IsNullOrWhiteSpace(u.Nombre) ? u.Codigo : $"{u.Codigo} - {u.Nombre}", u.Id.ToString()))
                        .ToList();
                    if (dto.UsuarioId is int usuarioActual && usuarios.All(i => i.Value != usuarioActual.ToString()))
                        usuarios.Add(new SelectListItem(codigoUsuarioActual ?? $"#{usuarioActual}", usuarioActual.ToString()));
                }
            }
            ViewBag.Usuarios = usuarios;

            return null;
        }
    }
}
