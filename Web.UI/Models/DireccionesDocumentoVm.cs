using Web.ApiClient.Dtos.DireccionDocumento;

namespace Web.UI.Models
{
    /// <summary>
    /// Modelo del parcial _DireccionesDocumento: las direcciones guardadas, el texto de dirección del documento (se muestra
    /// si no hay direcciones guardadas), si la sección es de solo lectura y el socio del documento.
    /// </summary>
    public record DireccionesDocumentoVm(DireccionesDocumentoDTO? Datos, string? Texto, bool SoloLectura, string? CodigoSn);
}
