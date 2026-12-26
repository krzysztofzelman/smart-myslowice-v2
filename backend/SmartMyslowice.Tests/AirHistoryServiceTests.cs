using System.Net;
using SmartMyslowice.Api.DTOs;
using SmartMyslowice.Api.Models;
using SmartMyslowice.Api.Services;
using Xunit;

namespace SmartMyslowice.Tests;

public class AirHistoryServiceTests
{
    private const string HistoryJson = """
        {
          "history": [
            {
              "tillDateTime": "2026-12-26T12:00:00Z",
              "values": [
                { "name": "PM25", "value": 11.4 },
                { "name": "PM10", "value": 22.6 }
              ]
            },
            {
              "fromDateTime": "2026-12-26T11:00:00Z",
              "values": [
                { "name": "PM25", "value": null }
              ]
            }
          ]
        }
        """;

    [Fact]
    public async Task GetHistoryAsync_MapsMeasurementsAndHandlesMissingValues()
    {
        var handler = StubHttpMessageHandler.ReturningJson(HistoryJson);
        AirHistoryService service =
            AirQualityTestSupport.CreateAirHistoryService(handler);

        AirHistoryResult result = await service.GetHistoryAsync(555);

        Assert.Equal(AirHistoryStatus.Ok, result.Status);
        Assert.NotNull(result.Points);
        Assert.Equal(2, result.Points!.Count);
        AirHistoryPointDto first = result.Points[0];
        Assert.Equal("2026-12-26T12:00:00Z", first.Time);
        Assert.Equal(11, first.Pm25);
        Assert.Equal(23, first.Pm10);
        AirHistoryPointDto second = result.Points[1];
        Assert.Equal("2026-12-26T11:00:00Z", second.Time);
        Assert.Null(second.Pm25);
        Assert.Null(second.Pm10);
    }

    [Fact]
    public async Task GetHistoryAsync_ReturnsNotConfiguredWithoutAirlyKey()
    {
        var handler = StubHttpMessageHandler.ReturningJson(HistoryJson);
        AirHistoryService service = AirQualityTestSupport.CreateAirHistoryService(
            handler, airlyApiKey: null);

        AirHistoryResult result = await service.GetHistoryAsync(555);

        Assert.Equal(AirHistoryStatus.NotConfigured, result.Status);
        Assert.Null(result.Points);
        Assert.Equal(0, handler.CallCount);
    }

    [Fact]
    public async Task GetHistoryAsync_CachesDataPerInstallation()
    {
        var handler = StubHttpMessageHandler.ReturningJson(HistoryJson);
        var cache = new FakeMemoryCache();
        AirHistoryService service = AirQualityTestSupport.CreateAirHistoryService(
            handler, cache: cache);

        await service.GetHistoryAsync(1);
        await service.GetHistoryAsync(1);
        Assert.Equal(1, handler.CallCount);

        await service.GetHistoryAsync(2);
        Assert.Equal(2, handler.CallCount);

        cache.Advance(TimeSpan.FromMinutes(9));
        await service.GetHistoryAsync(1);
        Assert.Equal(2, handler.CallCount);

        cache.Advance(TimeSpan.FromMinutes(2));
        await service.GetHistoryAsync(1);
        Assert.Equal(3, handler.CallCount);
    }

    [Fact]
    public async Task GetHistoryAsync_ReturnsLastGoodDataAfterAirlyFailure()
    {
        bool airlyFails = false;
        var handler = new StubHttpMessageHandler((_, _) =>
        {
            if (airlyFails)
            {
                return Task.FromResult(new HttpResponseMessage(
                    HttpStatusCode.ServiceUnavailable));
            }

            return Task.FromResult(StubHttpMessageHandler.JsonResponse(HistoryJson));
        });
        var cache = new FakeMemoryCache();
        AirHistoryService service = AirQualityTestSupport.CreateAirHistoryService(
            handler, cache: cache);

        AirHistoryResult first = await service.GetHistoryAsync(555);
        cache.Advance(TimeSpan.FromMinutes(11));
        airlyFails = true;
        AirHistoryResult fallback = await service.GetHistoryAsync(555);

        Assert.Equal(AirHistoryStatus.Ok, first.Status);
        Assert.Equal(AirHistoryStatus.Ok, fallback.Status);
        Assert.Equal(2, fallback.Points!.Count);
        Assert.Equal(first.Points![0].Time, fallback.Points[0].Time);
    }

    [Fact]
    public async Task GetHistoryAsync_ReturnsUnavailableWhenAirlyFailsWithoutCache()
    {
        var handler = new StubHttpMessageHandler((_, _) =>
            Task.FromResult(new HttpResponseMessage(
                HttpStatusCode.TooManyRequests)));
        AirHistoryService service =
            AirQualityTestSupport.CreateAirHistoryService(handler);

        AirHistoryResult result = await service.GetHistoryAsync(555);
        AirHistoryResult second = await service.GetHistoryAsync(555);

        Assert.Equal(AirHistoryStatus.Unavailable, result.Status);
        Assert.Null(result.Points);
        Assert.Equal(AirHistoryStatus.Unavailable, second.Status);
        Assert.Equal(1, handler.CallCount);
    }

    [Fact]
    public async Task GetHistoryAsync_PreservesLastGoodWhenResponseIsIncomplete()
    {
        bool incomplete = false;
        var handler = new StubHttpMessageHandler((_, _) =>
        {
            string json = incomplete ? "{}" : HistoryJson;
            return Task.FromResult(StubHttpMessageHandler.JsonResponse(json));
        });
        var cache = new FakeMemoryCache();
        AirHistoryService service = AirQualityTestSupport.CreateAirHistoryService(
            handler, cache: cache);

        AirHistoryResult first = await service.GetHistoryAsync(555);
        cache.Advance(TimeSpan.FromMinutes(11));
        incomplete = true;
        AirHistoryResult fallback = await service.GetHistoryAsync(555);

        Assert.Equal(AirHistoryStatus.Ok, first.Status);
        Assert.Equal(AirHistoryStatus.Ok, fallback.Status);
        Assert.Equal(first.Points!.Count, fallback.Points!.Count);
        Assert.Equal(first.Points[0].Time, fallback.Points[0].Time);
    }

    [Fact]
    public async Task GetHistoryAsync_LimitsCachedInstallations()
    {
        var handler = StubHttpMessageHandler.ReturningJson(HistoryJson);
        var cache = new FakeMemoryCache();
        AirHistoryService service = AirQualityTestSupport.CreateAirHistoryService(
            handler, cache: cache);

        for (int installationId = 1; installationId <= 32; installationId++)
        {
            await service.GetHistoryAsync(installationId);
        }

        Assert.Equal(32, handler.CallCount);

        await service.GetHistoryAsync(33);
        Assert.Equal(33, handler.CallCount);

        await service.GetHistoryAsync(32);
        Assert.Equal(33, handler.CallCount);

        await service.GetHistoryAsync(1);
        Assert.Equal(34, handler.CallCount);
    }

    [Fact]
    public async Task GetHistoryAsync_ExpiresLastGoodCache()
    {
        bool airlyFails = false;
        var handler = new StubHttpMessageHandler((_, _) =>
        {
            if (airlyFails)
            {
                return Task.FromResult(new HttpResponseMessage(
                    HttpStatusCode.ServiceUnavailable));
            }

            return Task.FromResult(StubHttpMessageHandler.JsonResponse(HistoryJson));
        });
        var cache = new FakeMemoryCache();
        AirHistoryService service = AirQualityTestSupport.CreateAirHistoryService(
            handler, cache: cache);

        await service.GetHistoryAsync(555);
        cache.Advance(TimeSpan.FromMinutes(11));
        airlyFails = true;
        AirHistoryResult fallback = await service.GetHistoryAsync(555);

        cache.Advance(TimeSpan.FromHours(25));
        AirHistoryResult expired = await service.GetHistoryAsync(555);

        Assert.Equal(AirHistoryStatus.Ok, fallback.Status);
        Assert.Equal(AirHistoryStatus.Unavailable, expired.Status);
        Assert.Null(expired.Points);
    }
}
