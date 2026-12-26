using System.Text.Json.Serialization;

namespace SmartMyslowice.Api.Models;

public sealed class GiosStationList
{
    [JsonPropertyName("Lista stacji pomiarowych")]
    public List<GiosStation>? Stations { get; set; }
}

public sealed class GiosStation
{
    [JsonPropertyName("Identyfikator stacji")]
    public int? StationId { get; set; }

    [JsonPropertyName("Nazwa stacji")]
    public string? Name { get; set; }

    [JsonPropertyName("WGS84 φ N")]
    public string? Latitude { get; set; }

    [JsonPropertyName("WGS84 λ E")]
    public string? Longitude { get; set; }

    [JsonPropertyName("Nazwa miasta")]
    public string? City { get; set; }

    [JsonPropertyName("Ulica")]
    public string? Street { get; set; }
}

public sealed class GiosSensorList
{
    [JsonPropertyName("Lista stanowisk pomiarowych dla podanej stacji")]
    public List<GiosSensor>? Sensors { get; set; }
}

public sealed class GiosSensor
{
    [JsonPropertyName("Identyfikator stanowiska")]
    public int? SensorId { get; set; }

    [JsonPropertyName("Wskaźnik - kod")]
    public string? Code { get; set; }
}

public sealed class GiosAirIndexResponse
{
    [JsonPropertyName("AqIndex")]
    public GiosAirIndex? AirIndex { get; set; }
}

public sealed class GiosAirIndex
{
    [JsonPropertyName("Data wykonania obliczeń indeksu")]
    public string? CalculatedAt { get; set; }

    [JsonPropertyName("Wartość indeksu")]
    public double? IndexValue { get; set; }

    [JsonPropertyName("Wartość indeksu dla wskaźnika PM2.5")]
    public double? Pm25IndexValue { get; set; }
}

public sealed class GiosMeasurementList
{
    [JsonPropertyName("Lista danych pomiarowych")]
    public List<GiosMeasurement>? Measurements { get; set; }
}

public sealed class GiosMeasurement
{
    [JsonPropertyName("Data")]
    public string? Date { get; set; }

    [JsonPropertyName("Wartość")]
    public double? Value { get; set; }
}
