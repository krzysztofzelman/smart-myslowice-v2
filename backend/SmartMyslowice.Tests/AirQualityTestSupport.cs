using Microsoft.Extensions.Caching.Memory;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.Logging;
using Microsoft.Extensions.Logging.Abstractions;
using SmartMyslowice.Api.Services;

namespace SmartMyslowice.Tests;

internal static class AirQualityTestSupport
{
    public static IConfiguration CreateConfiguration(string? airlyApiKey = null)
    {
        Dictionary<string, string?> values = new();

        if (airlyApiKey != null)
        {
            values["AIRLY_API_KEY"] = airlyApiKey;
        }

        return new ConfigurationBuilder()
            .AddInMemoryCollection(values)
            .Build();
    }

    public static AirQualityService CreateAirQualityService(
        StubHttpMessageHandler handler,
        string? airlyApiKey = null,
        IMemoryCache? cache = null,
        ILogger<AirQualityService>? logger = null,
        TimeSpan? refreshTimeout = null)
    {
        FakeHttpClientFactory factory = new(handler);
        IConfiguration configuration = CreateConfiguration(airlyApiKey);

        return new AirQualityService(
            new GiosClient(factory),
            new AirlyClient(factory, configuration),
            cache ?? new MemoryCache(new MemoryCacheOptions()),
            logger ?? NullLogger<AirQualityService>.Instance,
            refreshTimeout ?? TimeSpan.FromSeconds(12));
    }

    public static AirHistoryService CreateAirHistoryService(
        StubHttpMessageHandler handler,
        string? airlyApiKey = "test-key",
        IMemoryCache? cache = null,
        ILogger<AirHistoryService>? logger = null)
    {
        FakeHttpClientFactory factory = new(handler);
        IConfiguration configuration = CreateConfiguration(airlyApiKey);

        return new AirHistoryService(
            new AirlyClient(factory, configuration),
            cache ?? new MemoryCache(new MemoryCacheOptions()),
            logger ?? NullLogger<AirHistoryService>.Instance);
    }
}
