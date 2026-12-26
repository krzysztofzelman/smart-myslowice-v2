using SmartMyslowice.Api.DTOs;

namespace SmartMyslowice.Api.Models;

public enum AirHistoryStatus
{
    Ok,
    NotConfigured,
    Unavailable
}

public sealed record AirHistoryResult(
    AirHistoryStatus Status,
    List<AirHistoryPointDto>? Points);
