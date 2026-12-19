using Microsoft.AspNetCore.Mvc;
using SmartMyslowice.Api.DTOs;
using SmartMyslowice.Api.Services;

namespace SmartMyslowice.Api.Controllers;

[ApiController]
[Route("api/aed")]
public sealed class AedController(AedService service) : ControllerBase
{
    [HttpGet]
    public IReadOnlyList<AedLocation> Get()
    {
        return service.GetAll();
    }
}
