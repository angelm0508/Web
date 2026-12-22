namespace Web.ApiClient.Dtos.Lote
{
    public class LoteDetalleDTO : LoteDTO
    {
        public List<LoteExistenciaAlmacenDTO> Almacenes { get; set; } = new();
    }
}
