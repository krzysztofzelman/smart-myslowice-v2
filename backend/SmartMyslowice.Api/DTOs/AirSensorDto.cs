namespace SmartMyslowice.Api.DTOs;

public sealed class AirSensorDto
{
    public required string Id { get; set; }
    public required string Name { get; set; }
    public required string Address { get; set; }
    public required string City { get; set; }
    public int? Pm25 { get; set; }
    public int? Pm10 { get; set; }
    public required string Quality { get; set; }
    public string? UpdatedAt { get; set; }
    public required string Source { get; set; }
}
