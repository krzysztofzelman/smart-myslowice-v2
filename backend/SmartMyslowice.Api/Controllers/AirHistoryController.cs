using System.Globalization;
using Microsoft.AspNetCore.Mvc;
using SmartMyslowice.Api.Models;
using SmartMyslowice.Api.Services;

namespace SmartMyslowice.Api.Controllers;

[ApiController]
[Route("api/air-history")]
public sealed class AirHistoryController : ControllerBase
{
    private readonly AirHistoryService _airHistoryService;

    public AirHistoryController(AirHistoryService airHistoryService)
    {
        _airHistoryService = airHistoryService;
    }

    [HttpGet]
    public async Task<IActionResult> GetHistory(
        [FromQuery] string? installationId,
        CancellationToken cancellationToken)
    {
        if (int.TryParse(installationId, NumberStyles.None,
                CultureInfo.InvariantCulture, out int id) == false
            || id <= 0)
        {
            return BadRequest(new { error = "Invalid or missing installationId." });
        }

        AirHistoryResult result =
            await _airHistoryService.GetHistoryAsync(id, cancellationToken);

        return result.Status switch
        {
            AirHistoryStatus.Ok => Ok(result.Points),
            AirHistoryStatus.NotConfigured => StatusCode(
                StatusCodes.Status503ServiceUnavailable,
                new { error = "Air quality history is not configured." }),
            _ => StatusCode(
                StatusCodes.Status502BadGateway,
                new { error = "Air quality history is temporarily unavailable." })
        };
    }
}
