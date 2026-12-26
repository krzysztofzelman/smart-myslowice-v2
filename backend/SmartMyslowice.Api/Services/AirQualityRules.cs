namespace SmartMyslowice.Api.Services;

public static class AirQualityRules
{
    private static readonly Dictionary<string, string> AirlyLevels =
        new(StringComparer.Ordinal)
        {
            ["VERY_LOW"] = "good",
            ["LOW"] = "good",
            ["MEDIUM"] = "moderate",
            ["HIGH"] = "poor",
            ["VERY_HIGH"] = "poor"
        };

    public static string? IndexValueToQuality(double? value)
    {
        if (value == null)
        {
            return null;
        }

        if (value <= 1)
        {
            return "good";
        }

        if (value <= 3)
        {
            return "moderate";
        }

        return "poor";
    }

    public static string Pm25ToQuality(int? value)
    {
        if (value == null)
        {
            return "unknown";
        }

        if (value < 25)
        {
            return "good";
        }

        if (value < 50)
        {
            return "moderate";
        }

        return "poor";
    }

    public static string AirlyLevelToQuality(string? level, int? pm25)
    {
        if (level != null && AirlyLevels.TryGetValue(level, out string? quality))
        {
            return quality;
        }

        return Pm25ToQuality(pm25);
    }

    public static int? RoundMeasurement(double? value)
    {
        if (value == null)
        {
            return null;
        }

        return (int)Math.Round(value.Value, MidpointRounding.AwayFromZero);
    }
}
