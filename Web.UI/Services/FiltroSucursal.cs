namespace Web.UI
{
    /// <summary>Filtra los almacenes que se ofrecen en un documento: los de su sucursal y los que no tienen sucursal.</summary>
    public static class FiltroSucursal
    {
        public static Web.ApiClient.Dtos.Respuesta<IEnumerable<Web.ApiClient.Dtos.Almacen.AlmacenDTO>> Almacenes(
            Web.ApiClient.Dtos.Respuesta<IEnumerable<Web.ApiClient.Dtos.Almacen.AlmacenDTO>> respuesta, string? sucursal)
        {
            if (string.IsNullOrWhiteSpace(sucursal) || respuesta.Dato is null)
                return respuesta;
            respuesta.Dato = respuesta.Dato
                .Where(a => string.IsNullOrEmpty(a.CodSucursal) || a.CodSucursal == sucursal)
                .ToList();
            return respuesta;
        }
    }
}
