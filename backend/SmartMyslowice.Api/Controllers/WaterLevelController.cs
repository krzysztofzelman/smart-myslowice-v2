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

        [HttpGet("stations-count")]
        public async Task<IActionResult> GetStationsCount()
        {
            var stations = await _imgwClient.GetStationsAsync();

            int supportedStations = 0;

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
                    supportedStations++;
                }
            }

            return Ok(new { totalStations = stations.Count, supportedStations });
        }
    } 
} 