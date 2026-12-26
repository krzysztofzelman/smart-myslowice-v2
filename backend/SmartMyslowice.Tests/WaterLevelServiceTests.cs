using System.Net;
using Microsoft.Extensions.Caching.Memory;
using SmartMyslowice.Api.DTOs;
using SmartMyslowice.Api.Services;
using Xunit;

namespace SmartMyslowice.Tests;

public class WaterLevelServiceTests
{
    private const string ImgwStationsJson = """
        [
          {
            "id_stacji": "150190070",
            "stacja": "Szabelnia",
            "rzeka": "-",
            "wojewodztwo": "śląskie",
            "lat": "50.2594",
            "lon": "19.1367",
            "stan_wody": "29",
            "stan_ostrzegawczy": "70",
            "stan_alarmowy": "100",
            "stan_wody_data_pomiaru": "2026-12-26 12:50:00"
          },
          {
            "id_stacji": "150150060",
            "stacja": "Przemsza testowa",
            "rzeka": "Przemsza",
            "wojewodztwo": "śląskie",
            "lat": "50.213",
            "lon": "19.200",
            "stan_wody": "80",
            "stan_ostrzegawczy": "70",
            "stan_alarmowy": "100",
            "stan_wody_data_pomiaru": "2026-12-26 12:50:00"
          },
          {
            "id_stacji": "150160050",
            "stacja": "Wisła testowa",
            "rzeka": "Wisła",
            "wojewodztwo": "małopolskie",
            "lat": "50.400",
            "lon": "19.300",
            "stan_wody": "120",
            "stan_ostrzegawczy": "70",
            "stan_alarmowy": "100",
            "stan_wody_data_pomiaru": "2026-12-26 12:50:00"
          },
          {
            "id_stacji": "150170070",
            "stacja": "Odra testowa",
            "rzeka": "Odra",
            "wojewodztwo": "śląskie",
            "lat": "50.213",
            "lon": "19.166",
            "stan_wody": "50",
            "stan_ostrzegawczy": "70",
            "stan_alarmowy": "100",
            "stan_wody_data_pomiaru": "2026-12-26 12:50:00"
          },
          {
            "id_stacji": "150180080",
            "stacja": "Wisła daleko",
            "rzeka": "Wisła",
            "wojewodztwo": "małopolskie",
            "lat": "52.000",
            "lon": "19.000",
            "stan_wody": "50",
            "stan_ostrzegawczy": "70",
            "stan_alarmowy": "100",
            "stan_wody_data_pomiaru": "2026-12-26 12:50:00"
          },
          {
            "id_stacji": "150110010",
            "stacja": "Złe współrzędne",
            "rzeka": "Wisła",
            "wojewodztwo": "śląskie",
            "lat": "abc",
            "lon": "19.000",
            "stan_wody": "50",
            "stan_ostrzegawczy": "70",
            "stan_alarmowy": "100",
            "stan_wody_data_pomiaru": "2026-12-26 12:50:00"
          },
          {
            "id_stacji": "150120020",
            "stacja": "Współrzędne poza zakresem",
            "rzeka": "Wisła",
            "wojewodztwo": "śląskie",
            "lat": "95",
            "lon": "19.000",
            "stan_wody": "50",
            "stan_ostrzegawczy": "70",
            "stan_alarmowy": "100",
            "stan_wody_data_pomiaru": "2026-12-26 12:50:00"
          }
        ]
        """;

    private const string ImgwStationWithoutDataJson = """
        [
          {
            "id_stacji": "150140040",
            "stacja": "Stacja bez danych",
            "rzeka": "Brynica",
            "wojewodztwo": null,
            "lat": "50.250",
            "lon": "19.166",
            "stan_wody": null,
            "stan_ostrzegawczy": null,
            "stan_alarmowy": null,
            "stan_wody_data_pomiaru": null
          }
        ]
        """;

    [Fact]
    public void CalculateDistanceKm_SameCoordinates_ReturnsZero()
    {
        var handler = StubHttpMessageHandler.ReturningJson("[]");
        WaterLevelService service = WaterLevelTestSupport.CreateService(handler);

        double result = service.CalculateDistanceKm(50, 19, 50, 19);

        Assert.Equal(0.0, result);
    }

    [Fact]
    public void IsStationInRange_ValidDistance_ReturnsTrue()
    {
        var handler = StubHttpMessageHandler.ReturningJson("[]");
        WaterLevelService service = WaterLevelTestSupport.CreateService(handler);

        bool result = service.IsStationInRange(30);

        Assert.True(result);
    }

    [Fact]
    public async Task GetWaterLevelsAsync_FiltersMapsAndSortsStations()
    {
        var handler = StubHttpMessageHandler.ReturningJson(ImgwStationsJson);
        WaterLevelService service = WaterLevelTestSupport.CreateService(handler);

        List<WaterLevelDto>? stations = await service.GetWaterLevelsAsync();

        Assert.NotNull(stations);
        Assert.Equal(
            new[] { "150150060", "150190070", "150160050" },
            stations!.Select(station => station.Id));

        WaterLevelDto przemsza = stations[0];
        Assert.Equal("Przemsza testowa", przemsza.Name);
        Assert.Equal("Przemsza", przemsza.River);
        Assert.Equal("warning", przemsza.Status);
        Assert.Equal(80, przemsza.Level);
        Assert.Equal(2, przemsza.Dist);

        WaterLevelDto szabelnia = stations[1];
        Assert.Equal("Szabelnia", szabelnia.Name);
        Assert.Equal("Brynica", szabelnia.River);
        Assert.Equal("śląskie", szabelnia.Province);
        Assert.Equal(29, szabelnia.Level);
        Assert.Equal(70, szabelnia.WarningLevel);
        Assert.Equal(100, szabelnia.AlarmLevel);
        Assert.Equal("safe", szabelnia.Status);
        Assert.Equal("2026-12-26 12:50:00", szabelnia.MeasuredAt);
        Assert.Equal(new[] { 50.2594, 19.1367 }, szabelnia.Coordinates);
        Assert.Equal(6, szabelnia.Dist);

        WaterLevelDto wisla = stations[2];
        Assert.Equal("Wisła testowa", wisla.Name);
        Assert.Equal("Wisła", wisla.River);
        Assert.Equal("danger", wisla.Status);
        Assert.Equal(23, wisla.Dist);
    }

    [Fact]
    public async Task GetWaterLevelsAsync_KeepsNullValues()
    {
        var handler = StubHttpMessageHandler.ReturningJson(ImgwStationWithoutDataJson);
        WaterLevelService service = WaterLevelTestSupport.CreateService(handler);

        List<WaterLevelDto>? stations = await service.GetWaterLevelsAsync();

        Assert.NotNull(stations);
        WaterLevelDto station = Assert.Single(stations!);
        Assert.Equal("150140040", station.Id);
        Assert.Null(station.Province);
        Assert.Null(station.Level);
        Assert.Null(station.WarningLevel);
        Assert.Null(station.AlarmLevel);
        Assert.Null(station.MeasuredAt);
        Assert.Equal("unknown", station.Status);
        Assert.Equal(new[] { 50.25, 19.166 }, station.Coordinates);
        Assert.Equal(4, station.Dist);
    }

    [Fact]
    public void GetWaterLevelStatus_ReturnsExpectedStatus()
    {
        var handler = StubHttpMessageHandler.ReturningJson("[]");
        WaterLevelService service = WaterLevelTestSupport.CreateService(handler);

        Assert.Equal("unknown", service.GetWaterLevelStatus(null, 70, 100));
        Assert.Equal("safe", service.GetWaterLevelStatus(29, 70, 100));
        Assert.Equal("warning", service.GetWaterLevelStatus(70, 70, 100));
        Assert.Equal("danger", service.GetWaterLevelStatus(100, 70, 100));
        Assert.Equal("safe", service.GetWaterLevelStatus(80, null, 100));
        Assert.Equal("warning", service.GetWaterLevelStatus(80, 70, null));
    }

    [Fact]
    public void ShouldIncludeStation_WhitelistedStation_IsAlwaysIncluded()
    {
        var handler = StubHttpMessageHandler.ReturningJson("[]");
        WaterLevelService service = WaterLevelTestSupport.CreateService(handler);

        Assert.True(service.ShouldIncludeStation("Odra", 500, "150190070"));
        Assert.Equal("Brynica", service.GetRiverName("150190070", "-"));
        Assert.False(service.ShouldIncludeStation("Odra", 10, "150170070"));
        Assert.False(service.ShouldIncludeStation("Wisła", 60, "150180080"));
    }

    [Fact]
    public async Task GetWaterLevelsAsync_UsesCacheForFifteenMinutes()
    {
        var handler = StubHttpMessageHandler.ReturningJson(ImgwStationsJson);
        var cache = new FakeMemoryCache();
        WaterLevelService service = WaterLevelTestSupport.CreateService(handler, cache);

        List<WaterLevelDto>? first = await service.GetWaterLevelsAsync();
        cache.Advance(TimeSpan.FromMinutes(14));
        List<WaterLevelDto>? second = await service.GetWaterLevelsAsync();

        Assert.Equal(1, handler.CallCount);
        Assert.NotNull(first);
        Assert.NotNull(second);
        Assert.Equal(
            first!.Select(station => station.Id),
            second!.Select(station => station.Id));

        cache.Advance(TimeSpan.FromMinutes(2));
        await service.GetWaterLevelsAsync();

        Assert.Equal(2, handler.CallCount);
    }

    [Fact]
    public async Task GetWaterLevelsAsync_ReturnsLastGoodResultWhenImgwFails()
    {
        bool imgwFails = false;
        var handler = new StubHttpMessageHandler((_, _) =>
        {
            if (imgwFails)
            {
                return Task.FromResult(new HttpResponseMessage(
                    HttpStatusCode.ServiceUnavailable));
            }

            return Task.FromResult(
                StubHttpMessageHandler.JsonResponse(ImgwStationsJson));
        });
        var cache = new FakeMemoryCache();
        WaterLevelService service = WaterLevelTestSupport.CreateService(handler, cache);

        List<WaterLevelDto>? first = await service.GetWaterLevelsAsync();
        cache.Advance(TimeSpan.FromMinutes(16));
        imgwFails = true;
        List<WaterLevelDto>? fallback = await service.GetWaterLevelsAsync();

        Assert.Equal(2, handler.CallCount);
        Assert.NotNull(first);
        Assert.NotNull(fallback);
        Assert.Equal(
            first!.Select(station => station.Id),
            fallback!.Select(station => station.Id));
    }

    [Fact]
    public async Task GetWaterLevelsAsync_ReturnsNullWhenImgwFailsWithoutCache()
    {
        var httpErrorHandler = new StubHttpMessageHandler((_, _) =>
            Task.FromResult(new HttpResponseMessage(HttpStatusCode.InternalServerError)));
        WaterLevelService httpErrorService =
            WaterLevelTestSupport.CreateService(httpErrorHandler);
        Assert.Null(await httpErrorService.GetWaterLevelsAsync());

        var invalidJsonHandler =
            StubHttpMessageHandler.ReturningJson("this is not json");
        WaterLevelService invalidJsonService =
            WaterLevelTestSupport.CreateService(invalidJsonHandler);
        Assert.Null(await invalidJsonService.GetWaterLevelsAsync());

        var timeoutHandler = new StubHttpMessageHandler((_, _) =>
            Task.FromException<HttpResponseMessage>(new TaskCanceledException("timeout")));
        WaterLevelService timeoutService =
            WaterLevelTestSupport.CreateService(timeoutHandler);
        Assert.Null(await timeoutService.GetWaterLevelsAsync());
    }

    [Fact]
    public async Task GetWaterLevelsAsync_DoesNotDuplicateConcurrentImgwRequests()
    {
        var requestStarted = new TaskCompletionSource(
            TaskCreationOptions.RunContinuationsAsynchronously);
        var releaseRequest = new TaskCompletionSource(
            TaskCreationOptions.RunContinuationsAsynchronously);
        var handler = new StubHttpMessageHandler(async (_, _) =>
        {
            requestStarted.TrySetResult();
            await releaseRequest.Task;
            return StubHttpMessageHandler.JsonResponse(ImgwStationsJson);
        });
        WaterLevelService service = WaterLevelTestSupport.CreateService(handler);

        Task<List<WaterLevelDto>?> first = service.GetWaterLevelsAsync();
        await requestStarted.Task;
        Task<List<WaterLevelDto>?> second = service.GetWaterLevelsAsync();
        releaseRequest.SetResult();
        List<WaterLevelDto>?[] results = await Task.WhenAll(first, second);

        Assert.Equal(1, handler.CallCount);
        Assert.All(results, result => Assert.NotNull(result));
    }
}
