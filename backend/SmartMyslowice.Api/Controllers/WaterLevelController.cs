using Microsoft.AspNetCore.Mvc;
using SmartMyslowice.Api.Services;

namespace SmartMyslowice.Api.Controllers
{
    [ApiController]
    [Route("api/water-level")]
    public class WaterLevelController : ControllerBase
    {
        private readonly WaterLevelService _waterLevelService;

        public WaterLevelController(WaterLevelService waterLevelService)
        {
            _waterLevelService = waterLevelService;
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
    } 
} 