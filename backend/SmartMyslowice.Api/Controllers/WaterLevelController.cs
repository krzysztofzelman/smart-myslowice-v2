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

            foreach (var station in stations)
            {
                if (_waterLevelService.IsSupportedRiver(station.RiverName))
                {
                    supportedStations++;
                }
            }

            return Ok(new { totalStations = stations.Count, supportedStations });
        }
    } 
} 