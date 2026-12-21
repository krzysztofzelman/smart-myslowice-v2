using System.Text.Json.Serialization;

namespace SmartMyslowice.Api.Models
{
    public class ImgwStation
    {
        [JsonPropertyName("id_stacji")]
        public string? StationId { get; set; }

        [JsonPropertyName("stacja")]
        public string? StationName { get; set; }

        [JsonPropertyName("rzeka")]
        public string? RiverName { get; set; }

        [JsonPropertyName("stan_wody")]
        public string? WaterLevel { get; set; }

        [JsonPropertyName("stan_ostrzegawczy")]
        public string? WarningLevel { get; set; }

        [JsonPropertyName("stan_alarmowy")]
        public string? AlarmLevel { get; set; }

        [JsonPropertyName("wojewodztwo")]
        public string? Province { get; set; }

        [JsonPropertyName("lat")]
        public string? Latitude { get; set; }

        [JsonPropertyName("lon")]
        public string? Longitude { get; set; }

        [JsonPropertyName("stan_wody_data_pomiaru")]
        public string? MeasuredAt { get; set; }
    }
}