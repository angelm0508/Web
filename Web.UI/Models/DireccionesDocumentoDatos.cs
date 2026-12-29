using Web.ApiClient.Dtos.DireccionSocioNegocio;

namespace Web.UI.Models;

public sealed record DireccionDeSocio(string Tipo, string Codigo, string? Calle, string? Bloque, string? CodigoPostal,
    string? Pais, string? Departamento, string? Municipio);

public static class DireccionesDocumentoDatos
{
    /// <summary>Direcciones de un socio para el formulario de documentos, ordenadas por tipo, línea (sin línea al final) y código.</summary>
    public static IReadOnlyList<DireccionDeSocio> DeSocio(IEnumerable<DireccionSocioNegocioDTO> todas, string codigoSn) =>
        todas.Where(d => d.CodigoSn == codigoSn)
            .OrderBy(d => d.TipoDireccion?.Trim().ToUpperInvariant(), StringComparer.Ordinal)
            .ThenBy(d => d.NumLinea ?? int.MaxValue)
            .ThenBy(d => d.Direccion, StringComparer.Ordinal)
            .Select(d => new DireccionDeSocio(d.TipoDireccion?.Trim().ToUpperInvariant() ?? "", d.Direccion,
                d.Calle, d.Bloque, d.CodigoPostal, d.Pais, d.Departamento, d.Municipio))
            .ToList();
}
