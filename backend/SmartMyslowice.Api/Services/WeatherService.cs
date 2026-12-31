using System.Net.Http.Json;
using System.Text.Json;
using SmartMyslowice.Api.DTOs;
using SmartMyslowice.Api.Models;

namespace SmartMyslowice.Api.Services
{
    public class WeatherService
    {
        private readonly IHttpClientFactory _httpClientFactory;
        private readonly IConfiguration _configuration;

        public WeatherService(
            IHttpClientFactory httpClientFactory,
            IConfiguration configuration)
        {
            _httpClientFactory = httpClientFactory;
            _configuration = configuration;
        }

        public int ConvertWindSpeed(double speed)
        {
            return (int)Math.Round(speed * 3.6);
        }

        public int RoundTemperature(double temperature)
        {
            return (int)Math.Round(temperature);
        }

        public WeatherDto MapWeather(OpenWeatherResponse response)
        {
            return new WeatherDto
            {
                Temp = RoundTemperature(response.Main.Temp),
                FeelsLike = RoundTemperature(response.Main.FeelsLike),
                Description = response.Weather[0].Description,
                Humidity = response.Main.Humidity,
                WindKmh = ConvertWindSpeed(response.Wind.Speed),
                Icon = response.Weather[0].Icon,
                Sunrise = response.Sys.Sunrise,
                Sunset = response.Sys.Sunset,
                IsMock = false
            };
        }

        public WeatherDto GetMockWeather()
        {
            return new WeatherDto
            {
                Temp = 18,
                FeelsLike = 16,
                Description = "pochmurnie z przejaśnieniami",
                Humidity = 65,
                WindKmh = 12,
                Icon = "04d",
                Sunrise = DateTimeOffset.UtcNow.ToUnixTimeSeconds() - 21600,
                Sunset = DateTimeOffset.UtcNow.ToUnixTimeSeconds() + 21600,
                IsMock = true
            };
        }

        public async Task<WeatherDto> GetWeatherAsync(
            CancellationToken cancellationToken = default)
        {
            string? apiKey = _configuration["OWM_API_KEY"];

            if (string.IsNullOrWhiteSpace(apiKey))
            {
                return GetMockWeather();
            }

            try
            {
                HttpClient client = _httpClientFactory.CreateClient("OpenWeather");

                client.Timeout = TimeSpan.FromSeconds(10);

                string url =
                    "https://api.openweathermap.org/data/2.5/weather" +
                    "?q=Myslowice&units=metric&lang=pl" +
                    $"&appid={Uri.EscapeDataString(apiKey)}";

                OpenWeatherResponse? response =
                    await client.GetFromJsonAsync<OpenWeatherResponse>(
                        url, cancellationToken);

                if (response == null || response.Weather.Count == 0)
                {
                    return GetMockWeather();
                }

                return MapWeather(response);
            }
            catch (HttpRequestException)
            {
                return GetMockWeather();
            }
            catch (JsonException)
            {
                return GetMockWeather();
            }
            catch (OperationCanceledException)
                when (!cancellationToken.IsCancellationRequested)
            {
                return GetMockWeather();
            }
        }
    }
}