namespace Web.UI.Services
{
    /// <summary>
    /// Nombre y logo de la empresa para el login y el menú (con respaldo si la API no responde o la empresa no está configurada).
    /// Solo el contrato: la implementación, el registro y la invalidación tras guardar la empresa llegan en la Tarea 6.
    /// </summary>
    public interface IMarcaEmpresa
    {
        Task<MarcaEmpresa> ObtenerAsync();

        /// <summary>Descarta lo guardado en memoria para que la próxima lectura vuelva a consultar la API.</summary>
        void Invalidar();
    }

    public record MarcaEmpresa(string Nombre, bool TieneLogo);
}
