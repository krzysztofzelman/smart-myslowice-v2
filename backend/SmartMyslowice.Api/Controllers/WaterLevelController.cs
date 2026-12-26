using SmartMyslowice.Api.DTOs;
using Microsoft.AspNetCore.Mvc;
using SmartMyslowice.Api.Services;

namespace SmartMyslowice.Api.Controllers
{
    [ApiController]
    [Route("api/water-level")]
    public class WaterLevelController : ControllerBase
    {
        private readonly WaterLevelService _waterLevelService;
        private readonly ImgwClient _imgwClient;

        public WaterLevelController(WaterLevelService waterLevelService, ImgwClient imgwClient)
        {
            _waterLevelService = waterLevelService;
            _imgwClient = imgwClient;
        }

        [HttpGet("analysis")]
        public IActionResult GetAnalysis(decimal previousLevel,
            decimal currentLevel, decimal warningLevel, decimal alarmLevel)
        {
            var status = _waterLevelService.GetWaterLevelStatus(
                currentLevel, warningLevel, alarmLevel);

            var trend = _waterLevelService.GetWaterLevelTrend(
                previousLevel, currentLevel);

            var change = _waterLevelService.CalculateWaterLevelChange(
                previousLevel, currentLevel);

            return Ok(new { previousLevel, currentLevel, status, trend, change });
        }

        [HttpGet]
        public async Task<IActionResult> GetWaterLevels()
        {
            var stations = await _imgwClient.GetStationsAsync();
                 
            List<WaterLevelDto> waterLevels = new List<WaterLevelDto>();

            const double myslowiceLatitude = 50.213;
            const double myslowiceLongitude = 19.166;

            foreach (var station in stations)
            {
                double? latitude = _waterLevelService.ParseCoordinate(station.Latitude);
                double? longitude = _waterLevelService.ParseCoordinate(station.Longitude);

                if (latitude == null || longitude == null)
                {
                    continue;
                }

                if (_waterLevelService.AreCoordinatesValid(latitude.Value, longitude.Value) == false)
                {
                    continue;
                }

                double distanceKm = _waterLevelService.CalculateDistanceKm(
                    myslowiceLatitude,
                    myslowiceLongitude,
                    latitude.Value,
                    longitude.Value);

                if (_waterLevelService.ShouldIncludeStation(
                    station.RiverName ?? "",
                    distanceKm,
                    station.StationId ?? ""))
                {                   
                    int? level = _waterLevelService.ParseWaterLevel(station.WaterLevel);
                    int? warningLevel = _waterLevelService.ParseWaterLevel(station.WarningLevel);
                    int? alarmLevel = _waterLevelService.ParseWaterLevel(station.AlarmLevel);
                    string status = _waterLevelService.GetWaterLevelStatus(
                        level,
                        warningLevel,
                        alarmLevel);
                    WaterLevelDto waterLevel = new WaterLevelDto
                    {
                        Id = station.StationId ?? "",
                        Name = station.StationName ?? "",
                        River = _waterLevelService.GetRiverName(
                            station.StationId ?? "", station.RiverName ?? ""),
                        Province = station.Province,
                        Level = level,
                        WarningLevel = warningLevel,
                        AlarmLevel = alarmLevel,
                        MeasuredAt = station.MeasuredAt,
                        Status = status,
                        Coordinates = new double[] { latitude.Value, longitude.Value },
                        Dist = (int)Math.Round(distanceKm)
                    };

                    waterLevels.Add(waterLevel);
                }
            }

            return Ok(waterLevels.OrderBy(station => station.Dist).ToList());
        }
    } 
} 