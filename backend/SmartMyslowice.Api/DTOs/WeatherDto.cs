using System.Text.Json.Serialization;
namespace SmartMyslowice.Api.DTOs
{
    public class WeatherDto
    {
        public int Temp { get; set; }
        public int FeelsLike { get; set; }
        public required string Description { get; set; }
        public int Humidity { get; set; }

        public int WindKmh { get; set; }
        public required string Icon { get; set; }
        public long Sunrise { get; set; }
        public long Sunset { get; set; }

        [JsonPropertyName("_mock")]
        public bool IsMock { get; set; }
    }
}