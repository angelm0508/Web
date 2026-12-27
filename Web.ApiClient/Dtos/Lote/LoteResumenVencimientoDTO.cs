namespace Web.ApiClient.Dtos.Lote
{
    /// <summary>Contadores de la tarjeta de vencimientos del inicio. Refleja <c>LoteResumenVencimientoDTO</c> de la API.</summary>
    public class LoteResumenVencimientoDTO
    {
        public int Dias { get; set; }
        public int Vencidos { get; set; }
        public int PorVencer { get; set; }
    }
}
