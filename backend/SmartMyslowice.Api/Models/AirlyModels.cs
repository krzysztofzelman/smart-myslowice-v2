using System.Text.Json.Serialization;

namespace SmartMyslowice.Api.Models;

public sealed class AirlyInstallation
{
    [JsonPropertyName("id")]
    public int Id { get; set; }

    [JsonPropertyName("address")]
    public AirlyAddress? Address { get; set; }
}

public sealed class AirlyAddress
{
    [JsonPropertyName("displayAddress1")]
    public string? DisplayAddress1 { get; set; }

    [JsonPropertyName("displayAddress2")]
    public string? DisplayAddress2 { get; set; }

    [JsonPropertyName("street")]
    public string? Street { get; set; }

    [JsonPropertyName("number")]
    public string? Number { get; set; }

    [JsonPropertyName("city")]
    public string? City { get; set; }
}

public sealed class AirlyMeasurements
{
    [JsonPropertyName("current")]
    public AirlyCurrent? Current { get; set; }

    [JsonPropertyName("history")]
    public List<AirlyHistoryEntry>? History { get; set; }
}

public sealed class AirlyCurrent
{
    [JsonPropertyName("tillDateTime")]
    public string? TillDateTime { get; set; }

    [JsonPropertyName("values")]
    public List<AirlyValue>? Values { get; set; }

    [JsonPropertyName("indexes")]
    public List<AirlyIndex>? Indexes { get; set; }
}

public sealed class AirlyHistoryEntry
{
    [JsonPropertyName("fromDateTime")]
    public string? FromDateTime { get; set; }

    [JsonPropertyName("tillDateTime")]
    public string? TillDateTime { get; set; }

    [JsonPropertyName("values")]
    public List<AirlyValue>? Values { get; set; }
}

public sealed class AirlyValue
{
    [JsonPropertyName("name")]
    public string? Name { get; set; }

    [JsonPropertyName("value")]
    public double? Value { get; set; }
}

public sealed class AirlyIndex
{
    [JsonPropertyName("level")]
    public string? Level { get; set; }
}
