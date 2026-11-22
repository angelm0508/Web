using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Mvc.Rendering;
using Web.ApiClient.Clientes;
using Web.ApiClient.Dtos;
using Web.ApiClient.Dtos.Empresa;
using Web.UI.Authorization;
using Web.UI.Services;

namespace Web.UI.Controllers
{
    /// <summary>Pantalla «Empresa» (Administración): identidad, dirección, contacto y logo de la empresa. Una sola empresa.</summary>
    [Authorize]
    public class EmpresaController : Controller
    {
        // Tope del logo en la Web (la API aplica el suyo y valida la firma del archivo).
        private const int MaximoBytesLogo = 1024 * 1024;

        private readonly IEmpresaApiClient _empresa;
        private readonly IPaisApiClient _paises;
        private readonly IDepartamentoApiClient _departamentos;
        private readonly IMunicipioApiClient _municipios;
        private readonly IMarcaEmpresa _marca;

        public EmpresaController(
            IEmpresaApiClient empresa,
            IPaisApiClient paises,
            IDepartamentoApiClient departamentos,
            IMunicipioApiClient municipios,
            IMarcaEmpresa marca)
        {
            _empresa = empresa;
            _paises = paises;
            _departamentos = departamentos;
            _municipios = municipios;
            _marca = marca;
        }

        [RequierePermiso("Empresa", Accion.Ver)]
        public async Task<IActionResult> Index()
        {
            var respuesta = await _empresa.ObtenerAsync();
            var paises = await _paises.ObtenerTodoAsync();
            var departamentos = await _departamentos.ObtenerTodoAsync();
            var municipios = await _municipios.ObtenerTodoAsync();

            // Sin los datos actuales o sin los catálogos la pantalla es de solo lectura y no tiene «Guardar»: un PUT con los
            // campos vacíos sobrescribiría los datos reales de la empresa.
            var cargada = respuesta.Resultado && respuesta.Dato is not null
                && paises.Resultado && departamentos.Resultado && municipios.Resultado;
            if (cargada)
            {
                ViewBag.ErrorCarga = null;
            }
            else
            {
                var mensaje = !respuesta.Resultado || respuesta.Dato is null ? respuesta.Mensaje
                    : !paises.Resultado ? paises.Mensaje
                    : !departamentos.Resultado ? departamentos.Mensaje
                    : municipios.Mensaje;
                ViewBag.ErrorCarga = string.IsNullOrWhiteSpace(mensaje) ? "La API no devolvió los datos de la empresa." : mensaje;
            }

            ViewBag.PuedeEditar = cargada && User.TienePermiso("Empresa", Accion.Actualizar);

            // Mismo patrón que el formulario de socios: País es un <select> normal; Departamento y Municipio dependen en
            // cascada y se pasan completos para filtrarlos en el navegador (catálogos pequeños).
            ViewBag.Paises = new SelectList(paises.Dato ?? [], "Codigo", "Nombre");
            ViewBag.Departamentos = departamentos.Dato ?? [];
            ViewBag.Municipios = municipios.Dato ?? [];

            return View(cargada ? respuesta.Dato! : new EmpresaDTO());
        }

        [HttpPost]
        [ValidateAntiForgeryToken]
        [RequierePermiso("Empresa", Accion.Actualizar)]
        public async Task<IActionResult> Guardar([FromBody] EmpresaGuardarDTO dto)
        {
            if (dto is null)
                return Json(new Respuesta<bool> { Resultado = false, Mensaje = "Los datos de la empresa son obligatorios." });

            var respuesta = await _empresa.GuardarAsync(dto);
            if (respuesta.Resultado)
                _marca.Invalidar();
            return Json(respuesta);
        }

        [HttpPost]
        [ValidateAntiForgeryToken]
        [RequierePermiso("Empresa", Accion.Actualizar)]
        [RequestSizeLimit(2 * 1024 * 1024)]
        public async Task<IActionResult> SubirLogo(IFormFile? archivo)
        {
            if (archivo is null || archivo.Length == 0)
                return Json(new Respuesta<bool> { Resultado = false, Mensaje = "Seleccione un archivo de imagen." });

            // El navegador ya lo valida; aquí se vuelve a revisar el tamaño (la API además verifica la firma del archivo).
            if (archivo.Length > MaximoBytesLogo)
                return Json(new Respuesta<bool> { Resultado = false, Mensaje = "El logo no puede pesar más de 1 MB." });

            using var memoria = new MemoryStream();
            await archivo.CopyToAsync(memoria);

            var contentType = string.IsNullOrWhiteSpace(archivo.ContentType) ? "application/octet-stream" : archivo.ContentType;
            var respuesta = await _empresa.GuardarLogoAsync(archivo.FileName, contentType, memoria.ToArray());
            if (respuesta.Resultado)
                _marca.Invalidar();
            return Json(respuesta);
        }

        [HttpPost]
        [ValidateAntiForgeryToken]
        [RequierePermiso("Empresa", Accion.Actualizar)]
        public async Task<IActionResult> QuitarLogo()
        {
            var respuesta = await _empresa.QuitarLogoAsync();
            if (respuesta.Resultado)
                _marca.Invalidar();
            return Json(respuesta);
        }
    }
}
