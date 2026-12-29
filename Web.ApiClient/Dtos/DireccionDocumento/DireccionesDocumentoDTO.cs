namespace Web.ApiClient.Dtos.DireccionDocumento;

public class DireccionDocumentoDTO
{
    public string? Codigo { get; set; }
    public string? Calle { get; set; }
    public string? Bloque { get; set; }
    public string? CodigoPostal { get; set; }
    public string? Pais { get; set; }
    public string? Departamento { get; set; }
    public string? Municipio { get; set; }
}

public class DireccionesDocumentoDTO
{
    public DireccionDocumentoDTO? Envio { get; set; }
    public DireccionDocumentoDTO? Facturacion { get; set; }
}
