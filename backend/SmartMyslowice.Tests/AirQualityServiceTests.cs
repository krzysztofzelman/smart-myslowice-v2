using System.Diagnostics;
using System.Globalization;
using System.Net;
using System.Net.Http.Headers;
using Microsoft.Extensions.Caching.Memory;
using SmartMyslowice.Api.DTOs;
using SmartMyslowice.Api.Models;
using SmartMyslowice.Api.Services;
using Xunit;

namespace SmartMyslowice.Tests;

public class AirQualityServiceTests
{
    [Fact]
    public void Classification_MatchesExpressRules()
    {
        Assert.Null(AirQualityRules.IndexValueToQuality(null));
        Assert.Equal("good", AirQualityRules.IndexValueToQuality(0));
        Assert.Equal("good", AirQualityRules.IndexValueToQuality(1));
        Assert.Equal("moderate", AirQualityRules.IndexValueToQuality(2));
        Assert.Equal("moderate", AirQualityRules.IndexValueToQuality(3));
        Assert.Equal("poor", AirQualityRules.IndexValueToQuality(4));

        Assert.Equal("unknown", AirQualityRules.Pm25ToQuality(null));
        Assert.Equal("good", AirQualityRules.Pm25ToQuality(24));
        Assert.Equal("moderate", AirQualityRules.Pm25ToQuality(25));
        Assert.Equal("moderate", AirQualityRules.Pm25ToQuality(49));
        Assert.Equal("poor", AirQualityRules.Pm25ToQuality(50));

        Assert.Equal("good", AirQualityRules.AirlyLevelToQuality("VERY_LOW", 80));
        Assert.Equal("good", AirQualityRules.AirlyLevelToQuality("LOW", 80));
        Assert.Equal("moderate", AirQualityRules.AirlyLevelToQuality("MEDIUM", 80));
        Assert.Equal("poor", AirQualityRules.AirlyLevelToQuality("HIGH", 10));
        Assert.Equal("poor", AirQualityRules.AirlyLevelToQuality("VERY_HIGH", 10));
        Assert.Equal("moderate", AirQualityRules.AirlyLevelToQuality("UNKNOWN", 30));
        Assert.Equal("unknown", AirQualityRules.AirlyLevelToQuality(null, null));
    }

    [Fact]
    public async Task GetAirQualityAsync_MapsGiosStationData()
    {
        const string stationsJson = """
            {
              "Lista stacji pomiarowych": [
                {
                  "Identyfikator stacji": 101,
                  "Nazwa stacji": "Mysłowice testowe",
                  "WGS84 φ N": "50.2395",
                  "WGS84 λ E": "19.1366",
                  "Nazwa miasta": "Mysłowice",
                  "Ulica": "ul. Testowa 1"
                }
              ]
            }
            """;
        var handler = new StubHttpMessageHandler((request, _) =>
        {
            string path = request.RequestUri!.AbsolutePath;
            if (path.EndsWith("/station/findAll"))
            {
                return Task.FromResult(StubHttpMessageHandler.JsonResponse(stationsJson));
            }

            if (path.EndsWith("/station/sensors/101"))
            {
                return Task.FromResult(StubHttpMessageHandler.JsonResponse("""
                    {
                      "Lista stanowisk pomiarowych dla podanej stacji": [
                        { "Identyfikator stanowiska": 1001, "Wskaźnik - kod": "PM2.5" },
                        { "Identyfikator stanowiska": 1002, "Wskaźnik - kod": "PM10" }
                      ]
                    }
                    """));
            }

            if (path.EndsWith("/aqindex/getIndex/101"))
            {
                return Task.FromResult(StubHttpMessageHandler.JsonResponse("""
                    {
                      "AqIndex": {
                        "Data wykonania obliczeń indeksu": "2026-12-26 14:20:30",
                        "Wartość indeksu": 2,
                        "Wartość indeksu dla wskaźnika PM2.5": null
                      }
                    }
                    """));
            }

            if (path.EndsWith("/data/getData/1001"))
            {
                return Task.FromResult(StubHttpMessageHandler.JsonResponse("""
                    {
                      "Lista danych pomiarowych": [
                        { "Data": "2026-12-26 14:30:00", "Wartość": null },
                        { "Data": "2026-12-26 14:00:00", "Wartość": 19.6 }
                      ]
                    }
                    """));
            }

            if (path.EndsWith("/data/getData/1002"))
            {
                return Task.FromResult(StubHttpMessageHandler.JsonResponse("""
                    {
                      "Lista danych pomiarowych": [
                        { "Data": "2026-12-26 14:00:00", "Wartość": 25.4 }
                      ]
                    }
                    """));
            }

            return Task.FromResult(new HttpResponseMessage(HttpStatusCode.NotFound));
        });
        AirQualityService service = AirQualityTestSupport.CreateAirQualityService(handler);

        List<AirSensorDto>? sensors = await service.GetAirQualityAsync();

        Assert.NotNull(sensors);
        AirSensorDto sensor = Assert.Single(sensors!);
        Assert.Equal("101", sensor.Id);
        Assert.Equal("Mysłowice testowe", sensor.Name);
        Assert.Equal("ul. Testowa 1", sensor.Address);
        Assert.Equal("Mysłowice", sensor.City);
        Assert.Equal(20, sensor.Pm25);
        Assert.Equal(25, sensor.Pm10);
        Assert.Equal("moderate", sensor.Quality);
        Assert.Equal("2026-12-26 14:20:30", sensor.UpdatedAt);
        Assert.Equal("gios", sensor.Source);
    }

    [Fact]
    public async Task GetAirQualityAsync_FiltersGiosStationsByDistanceAndLimit()
    {
        List<(int Id, string Name, double Lat, double Lon)> stations = new();
        for (int index = 0; index < 10; index++)
        {
            stations.Add((200 + index, $"Stacja {index}",
                50.2395 + index * 0.01, 19.1366));
        }

        stations.Add((999, "Daleka stacja", 52.0, 19.1366));
        stations.Add((998, "Złe współrzędne", double.NaN, 19.1366));
        string stationsJson = StationListJson(stations);
        var handler = new StubHttpMessageHandler((request, _) =>
        {
            string path = request.RequestUri!.AbsolutePath;
            if (path.EndsWith("/station/findAll"))
            {
                return Task.FromResult(StubHttpMessageHandler.JsonResponse(stationsJson));
            }

            if (path.Contains("/station/sensors/"))
            {
                return Task.FromResult(StubHttpMessageHandler.JsonResponse("""
                    { "Lista stanowisk pomiarowych dla podanej stacji": [] }
                    """));
            }

            return Task.FromResult(new HttpResponseMessage(HttpStatusCode.NotFound));
        });
        AirQualityService service = AirQualityTestSupport.CreateAirQualityService(handler);

        List<AirSensorDto>? sensors = await service.GetAirQualityAsync();

        Assert.NotNull(sensors);
        Assert.Equal(8, sensors!.Count);
        Assert.Equal(
            Enumerable.Range(200, 8).Select(id => id.ToString(CultureInfo.InvariantCulture)),
            sensors.Select(sensor => sensor.Id));
        Assert.All(sensors, sensor =>
        {
            Assert.Null(sensor.Pm25);
            Assert.Null(sensor.Pm10);
            Assert.Equal("unknown", sensor.Quality);
            Assert.Null(sensor.UpdatedAt);
        });
    }

    [Fact]
    public async Task GetAirQualityAsync_SkipsGiosStationWhenSensorsFail()
    {
        const string stationsJson = """
            {
              "Lista stacji pomiarowych": [
                {
                  "Identyfikator stacji": 301,
                  "Nazwa stacji": "Stacja z błędem",
                  "WGS84 φ N": "50.2395",
                  "WGS84 λ E": "19.1366"
                },
                {
                  "Identyfikator stacji": 302,
                  "Nazwa stacji": "Stacja poprawna",
                  "WGS84 φ N": "50.2400",
                  "WGS84 λ E": "19.1370"
                }
              ]
            }
            """;
        var handler = new StubHttpMessageHandler((request, _) =>
        {
            string path = request.RequestUri!.AbsolutePath;
            if (path.EndsWith("/station/findAll"))
            {
                return Task.FromResult(StubHttpMessageHandler.JsonResponse(stationsJson));
            }

            if (path.EndsWith("/station/sensors/301"))
            {
                return Task.FromResult(new HttpResponseMessage(
                    HttpStatusCode.InternalServerError));
            }

            if (path.EndsWith("/station/sensors/302"))
            {
                return Task.FromResult(StubHttpMessageHandler.JsonResponse("""
                    { "Lista stanowisk pomiarowych dla podanej stacji": [] }
                    """));
            }

            return Task.FromResult(new HttpResponseMessage(HttpStatusCode.NotFound));
        });
        AirQualityService service = AirQualityTestSupport.CreateAirQualityService(handler);

        List<AirSensorDto>? sensors = await service.GetAirQualityAsync();

        Assert.NotNull(sensors);
        AirSensorDto sensor = Assert.Single(sensors!);
        Assert.Equal("302", sensor.Id);
    }

    [Fact]
    public async Task GetAirQualityAsync_MapsAirlyInstallationAndSendsQuery()
    {
        List<Uri> airlyRequests = new();
        string? apiKeyHeader = null;
        var handler = new StubHttpMessageHandler((request, _) =>
        {
            string host = request.RequestUri!.Host;
            if (host == "api.gios.gov.pl")
            {
                return Task.FromResult(StubHttpMessageHandler.JsonResponse("""
                    { "Lista stacji pomiarowych": [] }
                    """));
            }

            airlyRequests.Add(request.RequestUri);
            apiKeyHeader = request.Headers.TryGetValues("apikey", out var values)
                ? values.Single()
                : null;

            if (request.RequestUri.AbsolutePath.EndsWith("/installations/nearest"))
            {
                return Task.FromResult(StubHttpMessageHandler.JsonResponse("""
                    [
                      {
                        "id": 555,
                        "address": {
                          "displayAddress1": "Mysłowice",
                          "displayAddress2": "Rynek 1",
                          "street": "Rynek",
                          "number": "1",
                          "city": "Mysłowice"
                        }
                      }
                    ]
                    """));
            }

            if (request.RequestUri.AbsolutePath.EndsWith("/measurements/installation"))
            {
                return Task.FromResult(StubHttpMessageHandler.JsonResponse("""
                    {
                      "current": {
                        "tillDateTime": "2026-12-26T14:00:00Z",
                        "values": [
                          { "name": "PM25", "value": 12.6 },
                          { "name": "PM10", "value": 30.2 }
                        ],
                        "indexes": [
                          { "level": "MEDIUM" }
                        ]
                      }
                    }
                    """));
            }

            return Task.FromResult(new HttpResponseMessage(HttpStatusCode.NotFound));
        });
        AirQualityService service = AirQualityTestSupport.CreateAirQualityService(
            handler, airlyApiKey: "test-key");

        List<AirSensorDto>? sensors = await service.GetAirQualityAsync();

        Assert.NotNull(sensors);
        AirSensorDto sensor = Assert.Single(sensors!);
        Assert.Equal("airly-555", sensor.Id);
        Assert.Equal("Mysłowice, Rynek 1", sensor.Name);
        Assert.Equal("Rynek 1", sensor.Address);
        Assert.Equal("Mysłowice", sensor.City);
        Assert.Equal(13, sensor.Pm25);
        Assert.Equal(30, sensor.Pm10);
        Assert.Equal("moderate", sensor.Quality);
        Assert.Equal("2026-12-26 14:00", sensor.UpdatedAt);
        Assert.Equal("airly", sensor.Source);

        Assert.Equal(2, airlyRequests.Count);
        Uri installationsRequest = airlyRequests[0];
        Assert.Contains("lat=50.2395", installationsRequest.Query);
        Assert.Contains("lng=19.1366", installationsRequest.Query);
        Assert.Contains("maxDistanceKM=5", installationsRequest.Query);
        Assert.Contains("maxResults=10", installationsRequest.Query);
        Assert.Equal("test-key", apiKeyHeader);
    }

    [Fact]
    public async Task GetAirQualityAsync_LimitsAirlyInstallationsAndSkipsFailures()
    {
        int measurementRequests = 0;
        string installationsJson = "[" + string.Join(",",
            Enumerable.Range(1, 12).Select(id =>
                $$"""{ "id": {{id}}, "address": { "displayAddress1": "Instalacja {{id}}" } }"""))
            + "]";
        var handler = new StubHttpMessageHandler((request, _) =>
        {
            if (request.RequestUri!.Host == "api.gios.gov.pl")
            {
                return Task.FromResult(StubHttpMessageHandler.JsonResponse("""
                    { "Lista stacji pomiarowych": [] }
                    """));
            }

            if (request.RequestUri.AbsolutePath.EndsWith("/installations/nearest"))
            {
                return Task.FromResult(
                    StubHttpMessageHandler.JsonResponse(installationsJson));
            }

            if (request.RequestUri.AbsolutePath.EndsWith("/measurements/installation"))
            {
                measurementRequests++;
                bool tooManyRequests = request.RequestUri.Query.Contains("installationId=1&")
                    || request.RequestUri.Query.EndsWith("installationId=1");
                if (tooManyRequests)
                {
                    return Task.FromResult(new HttpResponseMessage(
                        HttpStatusCode.TooManyRequests));
                }

                return Task.FromResult(StubHttpMessageHandler.JsonResponse("""
                    { "current": { "values": [], "indexes": null, "tillDateTime": null } }
                    """));
            }

            return Task.FromResult(new HttpResponseMessage(HttpStatusCode.NotFound));
        });
        AirQualityService service = AirQualityTestSupport.CreateAirQualityService(
            handler, airlyApiKey: "test-key");

        List<AirSensorDto>? sensors = await service.GetAirQualityAsync();

        Assert.NotNull(sensors);
        Assert.Equal(10, measurementRequests);
        Assert.Equal(9, sensors!.Count);
        Assert.DoesNotContain(sensors, sensor => sensor.Id == "airly-1");
        Assert.Contains(sensors, sensor => sensor.Id == "airly-2");
        Assert.All(sensors, sensor =>
        {
            Assert.Null(sensor.Pm25);
            Assert.Null(sensor.Pm10);
            Assert.Equal("unknown", sensor.Quality);
            Assert.Null(sensor.UpdatedAt);
        });
    }

    [Fact]
    public async Task GetAirQualityAsync_ReturnsGiosOnlyWhenAirlyKeyIsMissing()
    {
        var handler = new StubHttpMessageHandler((request, _) =>
        {
            if (request.RequestUri!.Host == "api.gios.gov.pl")
            {
                return Task.FromResult(StubHttpMessageHandler.JsonResponse("""
                    {
                      "Lista stacji pomiarowych": [
                        {
                          "Identyfikator stacji": 401,
                          "Nazwa stacji": "Stacja GIOŚ",
                          "WGS84 φ N": "50.2395",
                          "WGS84 λ E": "19.1366"
                        }
                      ]
                    }
                    """));
            }

            throw new InvalidOperationException("Airly must not be called without a key");
        });
        AirQualityService service = AirQualityTestSupport.CreateAirQualityService(handler);

        List<AirSensorDto>? sensors = await service.GetAirQualityAsync();

        Assert.NotNull(sensors);
        AirSensorDto sensor = Assert.Single(sensors!);
        Assert.Equal("401", sensor.Id);
        Assert.Equal("gios", sensor.Source);
    }

    [Fact]
    public async Task GetAirQualityAsync_ReturnsAirlyWhenGiosFails()
    {
        var handler = new StubHttpMessageHandler((request, _) =>
        {
            if (request.RequestUri!.Host == "api.gios.gov.pl")
            {
                return Task.FromResult(new HttpResponseMessage(
                    HttpStatusCode.ServiceUnavailable));
            }

            if (request.RequestUri.AbsolutePath.EndsWith("/installations/nearest"))
            {
                return Task.FromResult(StubHttpMessageHandler.JsonResponse("""
                    [ { "id": 601, "address": { "displayAddress1": "Airly 601" } } ]
                    """));
            }

            return Task.FromResult(StubHttpMessageHandler.JsonResponse("""
                {
                  "current": {
                    "tillDateTime": "2026-12-26T13:00:00Z",
                    "values": [ { "name": "PM25", "value": 10 } ],
                    "indexes": [ { "level": "LOW" } ]
                  }
                }
                """));
        });
        AirQualityService service = AirQualityTestSupport.CreateAirQualityService(
            handler, airlyApiKey: "test-key");

        List<AirSensorDto>? sensors = await service.GetAirQualityAsync();

        Assert.NotNull(sensors);
        AirSensorDto sensor = Assert.Single(sensors!);
        Assert.Equal("airly-601", sensor.Id);
        Assert.Equal(10, sensor.Pm25);
        Assert.Null(sensor.Pm10);
        Assert.Equal("good", sensor.Quality);
    }

    [Fact]
    public async Task GetAirQualityAsync_ReturnsNullWhenSourcesFailWithoutCache()
    {
        var httpErrorHandler = new StubHttpMessageHandler((request, _) =>
            Task.FromResult(new HttpResponseMessage(
                HttpStatusCode.ServiceUnavailable)));
        AirQualityService httpErrorService =
            AirQualityTestSupport.CreateAirQualityService(httpErrorHandler);
        Assert.Null(await httpErrorService.GetAirQualityAsync());

        var invalidJsonHandler = new StubHttpMessageHandler((_, _) =>
            Task.FromResult(StubHttpMessageHandler.JsonResponse("not json")));
        AirQualityService invalidJsonService =
            AirQualityTestSupport.CreateAirQualityService(invalidJsonHandler);
        Assert.Null(await invalidJsonService.GetAirQualityAsync());

        var bothSourcesFailHandler = new StubHttpMessageHandler((_, _) =>
            Task.FromResult(new HttpResponseMessage(HttpStatusCode.TooManyRequests)));
        AirQualityService bothSourcesFailService =
            AirQualityTestSupport.CreateAirQualityService(
                bothSourcesFailHandler, airlyApiKey: "test-key");
        Assert.Null(await bothSourcesFailService.GetAirQualityAsync());
    }

    [Fact]
    public async Task GetAirQualityAsync_CachesGiosAndAirlyForThirtyMinutes()
    {
        int giosStationRequests = 0;
        int airlyInstallationRequests = 0;
        var handler = new StubHttpMessageHandler((request, _) =>
        {
            if (request.RequestUri!.Host == "api.gios.gov.pl")
            {
                giosStationRequests++;
                if (request.RequestUri.AbsolutePath.EndsWith("/station/findAll"))
                {
                    return Task.FromResult(StubHttpMessageHandler.JsonResponse("""
                        { "Lista stacji pomiarowych": [] }
                        """));
                }
            }

            if (request.RequestUri.Host == "airapi.airly.eu")
            {
                if (request.RequestUri.AbsolutePath.EndsWith("/installations/nearest"))
                {
                    airlyInstallationRequests++;
                    return Task.FromResult(StubHttpMessageHandler.JsonResponse("[]"));
                }
            }

            return Task.FromResult(new HttpResponseMessage(HttpStatusCode.NotFound));
        });
        var cache = new FakeMemoryCache();
        AirQualityService service = AirQualityTestSupport.CreateAirQualityService(
            handler, airlyApiKey: "test-key", cache: cache);

        await service.GetAirQualityAsync();
        cache.Advance(TimeSpan.FromMinutes(29));
        await service.GetAirQualityAsync();

        Assert.Equal(1, giosStationRequests);
        Assert.Equal(1, airlyInstallationRequests);

        cache.Advance(TimeSpan.FromMinutes(2));
        await service.GetAirQualityAsync();

        Assert.Equal(2, giosStationRequests);
        Assert.Equal(2, airlyInstallationRequests);
    }

    [Fact]
    public async Task GetAirQualityAsync_ReturnsLastGoodGiosDataAfterFailure()
    {
        bool giosFails = false;
        var handler = new StubHttpMessageHandler((request, _) =>
        {
            if (giosFails)
            {
                return Task.FromResult(new HttpResponseMessage(
                    HttpStatusCode.ServiceUnavailable));
            }

            return Task.FromResult(StubHttpMessageHandler.JsonResponse("""
                {
                  "Lista stacji pomiarowych": [
                    {
                      "Identyfikator stacji": 501,
                      "Nazwa stacji": "Ostatnia poprawna",
                      "WGS84 φ N": "50.2395",
                      "WGS84 λ E": "19.1366"
                    }
                  ]
                }
                """));
        });
        var cache = new FakeMemoryCache();
        AirQualityService service = AirQualityTestSupport.CreateAirQualityService(
            handler, cache: cache);

        List<AirSensorDto>? first = await service.GetAirQualityAsync();
        cache.Advance(TimeSpan.FromMinutes(31));
        giosFails = true;
        List<AirSensorDto>? fallback = await service.GetAirQualityAsync();

        Assert.NotNull(first);
        Assert.NotNull(fallback);
        Assert.Equal("501", Assert.Single(fallback!).Id);
        Assert.Equal("Ostatnia poprawna", fallback![0].Name);
    }

    [Fact]
    public async Task GetAirQualityAsync_DoesNotDuplicateConcurrentGiosRequests()
    {
        int stationListRequests = 0;
        var requestStarted = new TaskCompletionSource(
            TaskCreationOptions.RunContinuationsAsynchronously);
        var releaseRequest = new TaskCompletionSource(
            TaskCreationOptions.RunContinuationsAsynchronously);
        var handler = new StubHttpMessageHandler(async (request, _) =>
        {
            if (request.RequestUri!.AbsolutePath.EndsWith("/station/findAll"))
            {
                stationListRequests++;
                requestStarted.TrySetResult();
                await releaseRequest.Task;
                return StubHttpMessageHandler.JsonResponse("""
                    { "Lista stacji pomiarowych": [] }
                    """);
            }

            return new HttpResponseMessage(HttpStatusCode.NotFound);
        });
        AirQualityService service = AirQualityTestSupport.CreateAirQualityService(handler);

        Task<List<AirSensorDto>?> first = service.GetAirQualityAsync();
        await requestStarted.Task;
        Task<List<AirSensorDto>?> second = service.GetAirQualityAsync();
        releaseRequest.SetResult();
        List<AirSensorDto>?[] results = await Task.WhenAll(first, second);

        Assert.Equal(1, stationListRequests);
        Assert.All(results, result => Assert.NotNull(result));
    }

    [Fact]
    public async Task GetAirQualityAsync_PreservesLastGoodGiosDataWhenAllStationRequestsFail()
    {
        bool stationRequestsFail = false;
        var handler = new StubHttpMessageHandler((request, _) =>
        {
            string path = request.RequestUri!.AbsolutePath;
            if (path.EndsWith("/station/findAll"))
            {
                return Task.FromResult(StubHttpMessageHandler.JsonResponse("""
                    {
                      "Lista stacji pomiarowych": [
                        {
                          "Identyfikator stacji": 701,
                          "Nazwa stacji": "Stacja 701",
                          "WGS84 φ N": "50.2395",
                          "WGS84 λ E": "19.1366"
                        }
                      ]
                    }
                    """));
            }

            if (path.EndsWith("/station/sensors/701"))
            {
                if (stationRequestsFail)
                {
                    return Task.FromResult(new HttpResponseMessage(
                        HttpStatusCode.ServiceUnavailable));
                }

                return Task.FromResult(StubHttpMessageHandler.JsonResponse("""
                    { "Lista stanowisk pomiarowych dla podanej stacji": [] }
                    """));
            }

            return Task.FromResult(new HttpResponseMessage(HttpStatusCode.NotFound));
        });
        var cache = new FakeMemoryCache();
        AirQualityService service =
            AirQualityTestSupport.CreateAirQualityService(handler, cache: cache);

        List<AirSensorDto>? first = await service.GetAirQualityAsync();
        cache.Advance(TimeSpan.FromMinutes(31));
        stationRequestsFail = true;
        List<AirSensorDto>? fallback = await service.GetAirQualityAsync();

        Assert.NotNull(first);
        Assert.Equal("701", Assert.Single(first!).Id);
        Assert.NotNull(fallback);
        Assert.Equal("701", Assert.Single(fallback!).Id);
    }

    [Fact]
    public async Task GetAirQualityAsync_ReturnsEmptyListForValidEmptyGiosResponse()
    {
        var handler = new StubHttpMessageHandler((request, _) =>
        {
            if (request.RequestUri!.AbsolutePath.EndsWith("/station/findAll"))
            {
                return Task.FromResult(StubHttpMessageHandler.JsonResponse("""
                    { "Lista stacji pomiarowych": [] }
                    """));
            }

            return Task.FromResult(new HttpResponseMessage(HttpStatusCode.NotFound));
        });
        AirQualityService service =
            AirQualityTestSupport.CreateAirQualityService(handler);

        List<AirSensorDto>? sensors = await service.GetAirQualityAsync();

        Assert.NotNull(sensors);
        Assert.Empty(sensors!);
    }

    [Fact]
    public async Task GetAirQualityAsync_PreservesLastGoodAirlyDataWhenAllMeasurementsFail()
    {
        bool measurementsFail = false;
        var handler = new StubHttpMessageHandler((request, _) =>
        {
            if (request.RequestUri!.Host == "api.gios.gov.pl")
            {
                return Task.FromResult(StubHttpMessageHandler.JsonResponse("""
                    { "Lista stacji pomiarowych": [] }
                    """));
            }

            if (request.RequestUri.AbsolutePath.EndsWith("/installations/nearest"))
            {
                return Task.FromResult(StubHttpMessageHandler.JsonResponse("""
                    [ { "id": 801, "address": { "displayAddress1": "Airly 801" } } ]
                    """));
            }

            if (request.RequestUri.AbsolutePath.EndsWith("/measurements/installation"))
            {
                if (measurementsFail)
                {
                    return Task.FromResult(new HttpResponseMessage(
                        HttpStatusCode.ServiceUnavailable));
                }

                return Task.FromResult(StubHttpMessageHandler.JsonResponse("""
                    {
                      "current": {
                        "tillDateTime": "2026-12-26T14:00:00Z",
                        "values": [ { "name": "PM25", "value": 14 } ],
                        "indexes": [ { "level": "LOW" } ]
                      }
                    }
                    """));
            }

            return Task.FromResult(new HttpResponseMessage(HttpStatusCode.NotFound));
        });
        var cache = new FakeMemoryCache();
        AirQualityService service = AirQualityTestSupport.CreateAirQualityService(
            handler, airlyApiKey: "test-key", cache: cache);

        List<AirSensorDto>? first = await service.GetAirQualityAsync();
        cache.Advance(TimeSpan.FromMinutes(31));
        measurementsFail = true;
        List<AirSensorDto>? fallback = await service.GetAirQualityAsync();

        Assert.NotNull(first);
        Assert.Equal("airly-801", Assert.Single(first!).Id);
        Assert.NotNull(fallback);
        AirSensorDto sensor = Assert.Single(fallback!);
        Assert.Equal("airly-801", sensor.Id);
        Assert.Equal(14, sensor.Pm25);
    }

    [Fact]
    public async Task GetAirQualityAsync_ReturnsLastGoodWithinRefreshTimeout()
    {
        bool hang = false;
        var handler = new StubHttpMessageHandler(async (request, cancellationToken) =>
        {
            if (request.RequestUri!.AbsolutePath.EndsWith("/station/findAll"))
            {
                if (hang)
                {
                    await Task.Delay(Timeout.InfiniteTimeSpan, cancellationToken);
                }

                return StubHttpMessageHandler.JsonResponse("""
                    {
                      "Lista stacji pomiarowych": [
                        {
                          "Identyfikator stacji": 901,
                          "Nazwa stacji": "Stacja 901",
                          "WGS84 φ N": "50.2395",
                          "WGS84 λ E": "19.1366"
                        }
                      ]
                    }
                    """);
            }

            if (request.RequestUri.AbsolutePath.EndsWith("/station/sensors/901"))
            {
                return StubHttpMessageHandler.JsonResponse("""
                    { "Lista stanowisk pomiarowych dla podanej stacji": [] }
                    """);
            }

            return new HttpResponseMessage(HttpStatusCode.NotFound);
        });
        var cache = new FakeMemoryCache();
        AirQualityService service = AirQualityTestSupport.CreateAirQualityService(
            handler,
            cache: cache,
            refreshTimeout: TimeSpan.FromMilliseconds(100));

        List<AirSensorDto>? first = await service.GetAirQualityAsync();
        cache.Advance(TimeSpan.FromMinutes(31));
        hang = true;

        Stopwatch stopwatch = Stopwatch.StartNew();
        List<AirSensorDto>? fallback = await service.GetAirQualityAsync();
        stopwatch.Stop();

        Assert.NotNull(first);
        Assert.Equal("901", Assert.Single(first!).Id);
        Assert.NotNull(fallback);
        Assert.Equal("901", Assert.Single(fallback!).Id);
        Assert.True(stopwatch.Elapsed < TimeSpan.FromSeconds(3),
            $"Refresh took {stopwatch.Elapsed} instead of timing out quickly.");
    }

    [Fact]
    public async Task GetAirQualityAsync_BacksOffAfterGios429UsingRetryAfter()
    {
        int stationListRequests = 0;
        bool rateLimited = true;
        var handler = new StubHttpMessageHandler((request, _) =>
        {
            if (request.RequestUri!.AbsolutePath.EndsWith("/station/findAll"))
            {
                stationListRequests++;
                if (rateLimited)
                {
                    HttpResponseMessage response = new(HttpStatusCode.TooManyRequests);
                    response.Headers.RetryAfter =
                        new RetryConditionHeaderValue(TimeSpan.FromSeconds(120));
                    return Task.FromResult(response);
                }

                return Task.FromResult(StubHttpMessageHandler.JsonResponse("""
                    { "Lista stacji pomiarowych": [] }
                    """));
            }

            return Task.FromResult(new HttpResponseMessage(HttpStatusCode.NotFound));
        });
        var cache = new FakeMemoryCache();
        AirQualityService service =
            AirQualityTestSupport.CreateAirQualityService(handler, cache: cache);

        List<AirSensorDto>? first = await service.GetAirQualityAsync();
        List<AirSensorDto>? second = await service.GetAirQualityAsync();

        Assert.Null(first);
        Assert.Null(second);
        Assert.Equal(1, stationListRequests);

        rateLimited = false;
        cache.Advance(TimeSpan.FromSeconds(121));
        List<AirSensorDto>? third = await service.GetAirQualityAsync();

        Assert.NotNull(third);
        Assert.Empty(third!);
        Assert.Equal(2, stationListRequests);
    }

    [Fact]
    public async Task GetAirQualityAsync_SharesAirlyRateLimitCooldownWithAirHistory()
    {
        int airlyRequests = 0;
        var handler = new StubHttpMessageHandler((request, _) =>
        {
            if (request.RequestUri!.Host == "api.gios.gov.pl")
            {
                return Task.FromResult(StubHttpMessageHandler.JsonResponse("""
                    { "Lista stacji pomiarowych": [] }
                    """));
            }

            airlyRequests++;
            HttpResponseMessage response = new(HttpStatusCode.TooManyRequests);
            response.Headers.RetryAfter =
                new RetryConditionHeaderValue(TimeSpan.FromSeconds(60));
            return Task.FromResult(response);
        });
        var cache = new FakeMemoryCache();
        AirQualityService airQualityService =
            AirQualityTestSupport.CreateAirQualityService(
                handler, airlyApiKey: "test-key", cache: cache);

        await airQualityService.GetAirQualityAsync();
        await airQualityService.GetAirQualityAsync();
        Assert.Equal(1, airlyRequests);

        AirHistoryService historyService =
            AirQualityTestSupport.CreateAirHistoryService(
                handler, airlyApiKey: "test-key", cache: cache);
        AirHistoryResult historyResult = await historyService.GetHistoryAsync(555);

        Assert.Equal(AirHistoryStatus.Unavailable, historyResult.Status);
        Assert.Equal(1, airlyRequests);
    }

    [Fact]
    public async Task GetAirQualityAsync_PreservesLastGoodWhenAllGiosMeasurementAndIndexRequestsFail()
    {
        bool detailsFail = false;
        var handler = new StubHttpMessageHandler((request, _) =>
        {
            string path = request.RequestUri!.AbsolutePath;
            if (path.EndsWith("/station/findAll"))
            {
                return Task.FromResult(StubHttpMessageHandler.JsonResponse("""
                    {
                      "Lista stacji pomiarowych": [
                        {
                          "Identyfikator stacji": 101,
                          "Nazwa stacji": "Stacja 101",
                          "WGS84 φ N": "50.2395",
                          "WGS84 λ E": "19.1366"
                        }
                      ]
                    }
                    """));
            }

            if (path.EndsWith("/station/sensors/101"))
            {
                return Task.FromResult(StubHttpMessageHandler.JsonResponse("""
                    {
                      "Lista stanowisk pomiarowych dla podanej stacji": [
                        { "Identyfikator stanowiska": 1001, "Wskaźnik - kod": "PM2.5" },
                        { "Identyfikator stanowiska": 1002, "Wskaźnik - kod": "PM10" }
                      ]
                    }
                    """));
            }

            if (detailsFail)
            {
                return Task.FromResult(new HttpResponseMessage(
                    HttpStatusCode.ServiceUnavailable));
            }

            if (path.EndsWith("/aqindex/getIndex/101"))
            {
                return Task.FromResult(StubHttpMessageHandler.JsonResponse("""
                    {
                      "AqIndex": {
                        "Data wykonania obliczeń indeksu": "2026-12-26 14:20:30",
                        "Wartość indeksu": 2,
                        "Wartość indeksu dla wskaźnika PM2.5": null
                      }
                    }
                    """));
            }

            if (path.EndsWith("/data/getData/1001"))
            {
                return Task.FromResult(StubHttpMessageHandler.JsonResponse("""
                    {
                      "Lista danych pomiarowych": [
                        { "Data": "2026-12-26 14:00:00", "Wartość": 20.4 }
                      ]
                    }
                    """));
            }

            if (path.EndsWith("/data/getData/1002"))
            {
                return Task.FromResult(StubHttpMessageHandler.JsonResponse("""
                    {
                      "Lista danych pomiarowych": [
                        { "Data": "2026-12-26 14:00:00", "Wartość": 25.4 }
                      ]
                    }
                    """));
            }

            return Task.FromResult(new HttpResponseMessage(HttpStatusCode.NotFound));
        });
        var cache = new FakeMemoryCache();
        AirQualityService service =
            AirQualityTestSupport.CreateAirQualityService(handler, cache: cache);

        List<AirSensorDto>? first = await service.GetAirQualityAsync();
        cache.Advance(TimeSpan.FromMinutes(31));
        detailsFail = true;
        List<AirSensorDto>? fallback = await service.GetAirQualityAsync();

        Assert.NotNull(first);
        AirSensorDto firstSensor = Assert.Single(first!);
        Assert.Equal(20, firstSensor.Pm25);
        Assert.Equal(25, firstSensor.Pm10);
        Assert.Equal("moderate", firstSensor.Quality);
        Assert.Equal("2026-12-26 14:20:30", firstSensor.UpdatedAt);

        Assert.NotNull(fallback);
        AirSensorDto fallbackSensor = Assert.Single(fallback!);
        Assert.Equal("101", fallbackSensor.Id);
        Assert.Equal(20, fallbackSensor.Pm25);
        Assert.Equal(25, fallbackSensor.Pm10);
        Assert.Equal("moderate", fallbackSensor.Quality);
        Assert.Equal("2026-12-26 14:20:30", fallbackSensor.UpdatedAt);
    }

    [Fact]
    public async Task GetAirQualityAsync_KeepsPartialGiosMeasurementsWhenOtherRequestsFail()
    {
        var handler = new StubHttpMessageHandler((request, _) =>
        {
            string path = request.RequestUri!.AbsolutePath;
            if (path.EndsWith("/station/findAll"))
            {
                return Task.FromResult(StubHttpMessageHandler.JsonResponse("""
                    {
                      "Lista stacji pomiarowych": [
                        {
                          "Identyfikator stacji": 102,
                          "Nazwa stacji": "Stacja 102",
                          "WGS84 φ N": "50.2395",
                          "WGS84 λ E": "19.1366"
                        }
                      ]
                    }
                    """));
            }

            if (path.EndsWith("/station/sensors/102"))
            {
                return Task.FromResult(StubHttpMessageHandler.JsonResponse("""
                    {
                      "Lista stanowisk pomiarowych dla podanej stacji": [
                        { "Identyfikator stanowiska": 1001, "Wskaźnik - kod": "PM2.5" },
                        { "Identyfikator stanowiska": 1002, "Wskaźnik - kod": "PM10" }
                      ]
                    }
                    """));
            }

            if (path.EndsWith("/data/getData/1002"))
            {
                return Task.FromResult(StubHttpMessageHandler.JsonResponse("""
                    {
                      "Lista danych pomiarowych": [
                        { "Data": "2026-12-26 14:00:00", "Wartość": 25.4 }
                      ]
                    }
                    """));
            }

            return Task.FromResult(new HttpResponseMessage(
                HttpStatusCode.ServiceUnavailable));
        });
        AirQualityService service =
            AirQualityTestSupport.CreateAirQualityService(handler);

        List<AirSensorDto>? sensors = await service.GetAirQualityAsync();

        Assert.NotNull(sensors);
        AirSensorDto sensor = Assert.Single(sensors!);
        Assert.Equal("102", sensor.Id);
        Assert.Null(sensor.Pm25);
        Assert.Equal(25, sensor.Pm10);
        Assert.Equal("unknown", sensor.Quality);
        Assert.Null(sensor.UpdatedAt);
    }

    [Fact]
    public async Task GetAirQualityAsync_PreservesLastGoodAirlyDataWhenCurrentIsMissing()
    {
        bool currentMissing = false;
        var handler = new StubHttpMessageHandler((request, _) =>
        {
            if (request.RequestUri!.Host == "api.gios.gov.pl")
            {
                return Task.FromResult(StubHttpMessageHandler.JsonResponse("""
                    { "Lista stacji pomiarowych": [] }
                    """));
            }

            if (request.RequestUri.AbsolutePath.EndsWith("/installations/nearest"))
            {
                return Task.FromResult(StubHttpMessageHandler.JsonResponse("""
                    [ { "id": 802, "address": { "displayAddress1": "Airly 802" } } ]
                    """));
            }

            if (request.RequestUri.AbsolutePath.EndsWith("/measurements/installation"))
            {
                string json = currentMissing
                    ? """{ "current": null }"""
                    : """
                      {
                        "current": {
                          "tillDateTime": "2026-12-26T14:00:00Z",
                          "values": [
                            { "name": "PM25", "value": 20.4 },
                            { "name": "PM10", "value": 25.4 }
                          ],
                          "indexes": [ { "level": "LOW" } ]
                        }
                      }
                      """;
                return Task.FromResult(StubHttpMessageHandler.JsonResponse(json));
            }

            return Task.FromResult(new HttpResponseMessage(HttpStatusCode.NotFound));
        });
        var cache = new FakeMemoryCache();
        AirQualityService service = AirQualityTestSupport.CreateAirQualityService(
            handler, airlyApiKey: "test-key", cache: cache);

        List<AirSensorDto>? first = await service.GetAirQualityAsync();
        cache.Advance(TimeSpan.FromMinutes(31));
        currentMissing = true;
        List<AirSensorDto>? fallback = await service.GetAirQualityAsync();

        Assert.NotNull(first);
        Assert.Equal("airly-802", Assert.Single(first!).Id);
        Assert.NotNull(fallback);
        AirSensorDto sensor = Assert.Single(fallback!);
        Assert.Equal("airly-802", sensor.Id);
        Assert.Equal(20, sensor.Pm25);
        Assert.Equal(25, sensor.Pm10);
        Assert.Equal("good", sensor.Quality);
        Assert.Equal("2026-12-26 14:00", sensor.UpdatedAt);
    }

    private static string StationListJson(
        IEnumerable<(int Id, string Name, double Lat, double Lon)> stations)
    {
        List<string> items = new();

        foreach (var station in stations)
        {
            string latitude = double.IsNaN(station.Lat)
                ? "NaN"
                : station.Lat.ToString(CultureInfo.InvariantCulture);
            string longitude = station.Lon.ToString(CultureInfo.InvariantCulture);
            items.Add($$"""
                {
                  "Identyfikator stacji": {{station.Id}},
                  "Nazwa stacji": "{{station.Name}}",
                  "WGS84 φ N": "{{latitude}}",
                  "WGS84 λ E": "{{longitude}}"
                }
                """);
        }

        return $$"""{ "Lista stacji pomiarowych": [{{string.Join(",", items)}}] }""";
    }
}
