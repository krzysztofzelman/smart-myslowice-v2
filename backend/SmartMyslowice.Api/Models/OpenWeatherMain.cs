using System.Text.Json.Serialization;

namespace SmartMyslowice.Api.Models
{
    public class OpenWeatherMain
    {
        public double Temp { get; set; }

        [JsonPropertyName("feels_like")]
        public double FeelsLike { get; set; }

        public int Humidity { get; set; }
    }

    public class OpenWeatherWind
    {
        public double Speed { get; set; }
    }

    public class OpenWeatherSys
    {
        public long Sunrise { get; set; }
        public long Sunset { get; set; }
    }
    public class OpenWeatherCondition
    {
        public required string Description { get; set; }
        public required string Icon { get; set; }
    }
    public class OpenWeatherResponse
    {
        public required OpenWeatherMain Main { get; set; }
        public required OpenWeatherWind Wind { get; set; }
        public required OpenWeatherSys Sys { get; set; }
        public required List<OpenWeatherCondition> Weather { get; set; }
    }
}