using System.Globalization;
using System.Text.Json;
using Microsoft.Extensions.Caching.Memory;
using SmartMyslowice.Api.DTOs;
using SmartMyslowice.Api.Models;

namespace SmartMyslowice.Api.Services
{
    public class WaterLevelService
    {
        private const double MyslowiceLatitude = 50.213;
        private const double MyslowiceLongitude = 19.166;
        private const int CacheDurationMinutes = 15;
        private const string CacheKey = "WaterLevels";
        private const string LastGoodCacheKey = "WaterLevelsLastGood";

        private readonly ImgwClient _imgwClient;
        private readonly IMemoryCache _memoryCache;
        private readonly ILogger<WaterLevelService> _logger;
        private readonly SemaphoreSlim _refreshLock = new SemaphoreSlim(1, 1);

        public WaterLevelService(
            ImgwClient imgwClient,
            IMemoryCache memoryCache,
            ILogger<WaterLevelService> logger)
        {
            _imgwClient = imgwClient;
            _memoryCache = memoryCache;
            _logger = logger;
        }

        public async Task<List<WaterLevelDto>?> GetWaterLevelsAsync()
        {
            if (_memoryCache.TryGetValue(CacheKey, out List<WaterLevelDto>? cached)
                && cached != null)
            {
                return cached;
            }

            await _refreshLock.WaitAsync();

            try
            {
                if (_memoryCache.TryGetValue(CacheKey, out cached) && cached != null)
                {
                    return cached;
                }

                try
                {
                    List<ImgwStation> stations = await _imgwClient.GetStationsAsync();
                    List<WaterLevelDto> waterLevels = BuildWaterLevels(stations);

                    _memoryCache.Set(CacheKey, waterLevels,
                        TimeSpan.FromMinutes(CacheDurationMinutes));
                    _memoryCache.Set(LastGoodCacheKey, waterLevels);

                    return waterLevels;
                }
                catch (HttpRequestException exception)
                {
                    _logger.LogError(exception, "IMGW returned an HTTP error");
                    return GetLastGoodWaterLevels();
                }
                catch (OperationCanceledException exception)
                {
                    _logger.LogError(exception, "IMGW request timed out");
                    return GetLastGoodWaterLevels();
                }
                catch (TimeoutException exception)
                {
                    _logger.LogError(exception, "IMGW request timed out");
                    return GetLastGoodWaterLevels();
                }
                catch (JsonException exception)
                {
                    _logger.LogError(exception, "IMGW returned invalid JSON");
                    return GetLastGoodWaterLevels();
                }
            }
            finally
            {
                _refreshLock.Release();
            }
        }

        private List<WaterLevelDto>? GetLastGoodWaterLevels()
        {
            if (_memoryCache.TryGetValue(LastGoodCacheKey,
                out List<WaterLevelDto>? lastGood) && lastGood != null)
            {
                _logger.LogWarning("Returning last cached water levels after IMGW failure");
                return lastGood;
            }

            return null;
        }

        private List<WaterLevelDto> BuildWaterLevels(List<ImgwStation> stations)
        {
            List<WaterLevelDto> waterLevels = new List<WaterLevelDto>();

            foreach (var station in stations)
            {
                double? latitude = ParseCoordinate(station.Latitude);
                double? longitude = ParseCoordinate(station.Longitude);

                if (latitude == null || longitude == null)
                {
                    continue;
                }

                if (AreCoordinatesValid(latitude.Value, longitude.Value) == false)
                {
                    continue;
                }

                double distanceKm = CalculateDistanceKm(
                    MyslowiceLatitude,
                    MyslowiceLongitude,
                    latitude.Value,
                    longitude.Value);

                if (ShouldIncludeStation(
                    station.RiverName ?? "",
                    distanceKm,
                    station.StationId ?? ""))
                {
                    int? level = ParseWaterLevel(station.WaterLevel);
                    int? warningLevel = ParseWaterLevel(station.WarningLevel);
                    int? alarmLevel = ParseWaterLevel(station.AlarmLevel);
                    string status = GetWaterLevelStatus(
                        level,
                        warningLevel,
                        alarmLevel);
                    WaterLevelDto waterLevel = new WaterLevelDto
                    {
                        Id = station.StationId ?? "",
                        Name = station.StationName ?? "",
                        River = GetRiverName(
                            station.StationId ?? "", station.RiverName ?? ""),
                        Province = station.Province,
                        Level = level,
                        WarningLevel = warningLevel,
                        AlarmLevel = alarmLevel,
                        MeasuredAt = station.MeasuredAt,
                        Status = status,
                        Coordinates = new double[] { latitude.Value, longitude.Value },
                        Dist = (int)Math.Round(distanceKm, MidpointRounding.AwayFromZero)
                    };

                    waterLevels.Add(waterLevel);
                }
            }

            return waterLevels.OrderBy(station => station.Dist).ToList();
        }

        public string GetWaterLevelStatus(decimal? waterLevel, decimal? warningLevel, decimal? alarmLevel)
        {
            if (waterLevel == null)
            {
                return "unknown";
            }

            else if (waterLevel >= alarmLevel)
            {
                return "danger";
            }
            else if (waterLevel >= warningLevel)
            {
                return "warning";
            }
            else
            {
                return "safe";
            }

        }
        public string GetWaterLevelTrend(decimal previousLevel, decimal currentLevel)
        {
            if (previousLevel > currentLevel)
            {
                return "Falling";
            }

            else if (previousLevel < currentLevel)
            {
                return "Rising";
            }

            else
            {
                return "Steady";
            }

        }
        public decimal CalculateWaterLevelChange(decimal previousLevel, decimal currentLevel)
        {
            return currentLevel - previousLevel;
        }
        public bool IsSupportedRiver(string? riverName)
        {
            if (riverName == null)
            {
                return false;
            }
            return riverName.ToLower().Contains("wisła") ||
                riverName.ToLower().Contains("przemsza") ||
                riverName.ToLower().Contains("brynica");

        }
        public bool IsStationInRange(double distanceKm)
        {
            return distanceKm <= 50 && distanceKm >= 0;
        }
        public bool ShouldIncludeStation(string riverName, double distanceKm, string stationId)
        {
            if (stationId == "150190070")
            {
                return true;
            }
            return IsSupportedRiver(riverName) && IsStationInRange(distanceKm);
        }

        public string GetRiverName(string stationId, string riverName)
        {
            if (stationId == "150190070")
            {
                return "Brynica";
            }

            return riverName;
        }

        public int? ParseWaterLevel(string? waterLevelText)
        {
            if (int.TryParse(waterLevelText, out int waterLevel))
            {
                return waterLevel;
            }

            return null;
        }
        public double? ParseCoordinate(string? coordinateText)
        {
            if (double.TryParse(coordinateText, NumberStyles.Float, CultureInfo.InvariantCulture, out double coordinate))
            {
                return coordinate;
            }

            return null;
        }
        public bool IsValidLatitude(double latitude)
        {
            return latitude >= -90 && latitude <=90;
        }

        public bool IsValidLongitude (double longitude)
        {
            return longitude >= -180 && longitude <= 180;
        }

        public bool AreCoordinatesValid(double latitude, double longitude)
        {
            return IsValidLatitude (latitude) && IsValidLongitude(longitude);
        }

        public double ConvertDegreesToRadians(double degrees)
        {
            return degrees * Math.PI / 180;
        }

        public double CalculateDistanceKm(double latitude1, double longitude1, double latitude2, double longitude2)
        {
            const double earthRadiusKm = 6371;

            double latitudeDifference = latitude2 - latitude1;
            double longitudeDifference = longitude2 - longitude1;

            double latitudeRadians = ConvertDegreesToRadians(latitudeDifference);
            double longitudeRadians = ConvertDegreesToRadians(longitudeDifference);

            double latitude1Radians = ConvertDegreesToRadians(latitude1);
            double latitude2Radians = ConvertDegreesToRadians(latitude2);

            double a = Math.Pow(Math.Sin(latitudeRadians / 2), 2)
                + Math.Cos(latitude1Radians)
                * Math.Cos(latitude2Radians)
                * Math.Pow(Math.Sin(longitudeRadians / 2), 2);

            a = Math.Clamp(a, 0, 1);

            double c = 2 * Math.Atan2(Math.Sqrt(a), Math.Sqrt(1 - a));

            return earthRadiusKm * c;
        }

    }
}
