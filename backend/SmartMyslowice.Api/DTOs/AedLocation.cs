using SmartMyslowice.Api.Models;

namespace SmartMyslowice.Api.DTOs;

public sealed record AedLocation(
    int Id,
    string Name,
    string Address,
    Coordinates Coordinates,
    string Access,
    string Description);
