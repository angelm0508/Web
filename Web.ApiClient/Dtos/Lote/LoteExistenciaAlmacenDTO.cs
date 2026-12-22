namespace Web.ApiClient.Dtos.Lote
{
    public class LoteExistenciaAlmacenDTO
    {
        public string CodAlmacen { get; set; } = "";
        public string? NombreAlmacen { get; set; }
        public decimal Disponible { get; set; }
    }
}
