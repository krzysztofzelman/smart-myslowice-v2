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

        [HttpGet]
        public async Task<IActionResult> GetWaterLevels()
        {
            List<WaterLevelDto>? waterLevels = await _waterLevelService.GetWaterLevelsAsync();

            if (waterLevels == null)
            {
                return StatusCode(StatusCodes.Status502BadGateway,
                    new { error = "Water level data is temporarily unavailable." });
            }

            return Ok(waterLevels);
        }
    }
}
