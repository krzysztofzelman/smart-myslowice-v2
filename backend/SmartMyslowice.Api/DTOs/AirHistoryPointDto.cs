namespace SmartMyslowice.Api.DTOs;

public sealed class AirHistoryPointDto
{
    public string? Time { get; set; }
    public int? Pm25 { get; set; }
    public int? Pm10 { get; set; }
}
