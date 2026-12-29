using SmartMyslowice.Api.DTOs;
using SmartMyslowice.Api.Models;
namespace SmartMyslowice.Api.Services
{
    public class WeatherService
    {
        public int ConvertWindSpeed(double speed)
        {
            return (int)Math.Round(speed * 3.6);
        }

        public int RoundTemperature(double temperature)
        {
            return (int)Math.Round(temperature);
        }
    }
}