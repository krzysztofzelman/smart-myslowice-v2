using System.Globalization;
using SmartMyslowice.Api.DTOs;

namespace SmartMyslowice.Api.Services
{
    public class WaterLevelService
    {
        private readonly ImgwClient _imgwClient;

        public WaterLevelService(ImgwClient imgwClient)
        {
            _imgwClient = imgwClient;
        }

        public async Task<List<WaterLevelDto>> GetWaterLevelsAsync()
        {
            var stations = await _imgwClient.GetStationsAsync();

            List<WaterLevelDto> waterLevels = new List<WaterLevelDto>();

            return waterLevels;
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