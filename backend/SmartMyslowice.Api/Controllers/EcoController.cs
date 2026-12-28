using Microsoft.AspNetCore.Mvc;
using SmartMyslowice.Api.DTOs;
using SmartMyslowice.Api.Services;

namespace SmartMyslowice.Api.Controllers;

[ApiController]
[Route("api/eco")]
public sealed class EcoController(EcoService service) : ControllerBase
{
    [HttpGet]
    public IReadOnlyList<EcoPointDto> Get()
    {
        return service.GetAll();
    }
}
