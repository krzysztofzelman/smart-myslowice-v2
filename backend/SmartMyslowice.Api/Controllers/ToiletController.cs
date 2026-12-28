using Microsoft.AspNetCore.Mvc;
using SmartMyslowice.Api.DTOs;
using SmartMyslowice.Api.Services;

namespace SmartMyslowice.Api.Controllers;

[ApiController]
[Route("api/toilets")]
public sealed class ToiletController(ToiletService service) : ControllerBase
{
    [HttpGet]
    public IReadOnlyList<ToiletLocationDto> Get()
    {
        return service.GetAll();
    }
}
