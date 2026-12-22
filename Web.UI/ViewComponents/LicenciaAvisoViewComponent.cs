using Microsoft.AspNetCore.Mvc;
using Web.UI.Services;

namespace Web.UI.ViewComponents
{
    /// <summary>Banda bajo el encabezado: período de gracia (amarilla) o de prueba (azul). Con licencia vigente, vencida o sin lectura no pinta nada.</summary>
    public class LicenciaAvisoViewComponent : ViewComponent
    {
        private readonly ILicenciaAviso _aviso;

        public LicenciaAvisoViewComponent(ILicenciaAviso aviso) => _aviso = aviso;

        public async Task<IViewComponentResult> InvokeAsync() => View(await _aviso.ObtenerAsync());
    }
}
