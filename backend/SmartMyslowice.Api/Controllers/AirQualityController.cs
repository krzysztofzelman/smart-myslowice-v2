using Microsoft.AspNetCore.Mvc;
using SmartMyslowice.Api.DTOs;
using SmartMyslowice.Api.Services;

namespace SmartMyslowice.Api.Controllers;

[ApiController]
[Route("api/air")]
public sealed class AirQualityController : ControllerBase
{
    private readonly AirQualityService _airQualityService;

    public AirQualityController(AirQualityService airQualityService)
    {
        _airQualityService = airQualityService;
    }

    [HttpGet]
    public async Task<IActionResult> GetAirQuality(
        CancellationToken cancellationToken)
    {
        List<AirSensorDto>? sensors =
            await _airQualityService.GetAirQualityAsync(cancellationToken);

        if (sensors == null)
        {
            return StatusCode(StatusCodes.Status502BadGateway,
                new { error = "Air quality data is temporarily unavailable." });
        }

        return Ok(sensors);
    }
}
