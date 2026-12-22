using Web.ApiClient.Dtos.Licencia;

namespace Web.UI.Services
{
    /// <summary>Estado de la licencia para el aviso del encabezado y el filtro de licencia vencida. Cacheado: es el mismo para toda la instalación.</summary>
    public interface ILicenciaAviso
    {
        /// <summary>Estado actual, o null si no se pudo leer (API caída, tiempo agotado).</summary>
        Task<LicenciaEstadoDTO?> ObtenerAsync();

        /// <summary>Descarta la caché (al guardar una clave o licencia, o sincronizar).</summary>
        void Invalidar();
    }
}
