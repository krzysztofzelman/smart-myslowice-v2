using System.Net;
using System.Text;
using System.Text.Json;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Logging;
using SmartMyslowice.Api.Services;
using Xunit;

namespace SmartMyslowice.Tests;

public sealed class ApiTests(WebApplicationFactory<Program> factory)
    : IClassFixture<WebApplicationFactory<Program>>
{
    [Theory]
    [InlineData("/api/aed")]
    [InlineData("/api/aed/?source=map")]
    public async Task AedReturnsAllLocationsInUtf8(string path)
    {
        using var client = factory.CreateClient();
        using var response = await client.GetAsync(path);
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        Assert.Equal("application/json", response.Content.Headers.ContentType?.MediaType);
        Assert.Equal("utf-8", response.Content.Headers.ContentType?.CharSet);

        var text = new UTF8Encoding(false, true).GetString(await response.Content.ReadAsByteArrayAsync());
        Assert.Contains("Urząd Miasta Mysłowice", text);
        using var json = JsonDocument.Parse(text);
        var locations = json.RootElement.EnumerateArray().ToArray();
        Assert.Equal(Enumerable.Range(1, 14), locations.Select(item => item.GetProperty("id").GetInt32()));
        foreach (var item in locations)
        {
            Assert.Equal(["id", "name", "address", "coordinates", "access", "description"],
                item.EnumerateObject().Select(field => field.Name));
            foreach (var field in new[] { "name", "address", "access", "description" })
                Assert.False(string.IsNullOrWhiteSpace(item.GetProperty(field).GetString()));

            var coordinates = item.GetProperty("coordinates");
            Assert.Equal(["lat", "lng"], coordinates.EnumerateObject().Select(field => field.Name));
            Assert.InRange(coordinates.GetProperty("lat").GetDouble(), 50, 51);
            Assert.InRange(coordinates.GetProperty("lng").GetDouble(), 19, 20);
        }
        Assert.Equal("Pon–Pt 7:30–17:00", locations[1].GetProperty("access").GetString());
        Assert.Equal("Na zewnętrznej ścianie remizy, zielona kapsuła Rotaid",
            locations[9].GetProperty("description").GetString());
    }

    [Fact]
    public async Task HealthIsAvailableWithoutNode()
    {
        using var client = factory.CreateClient();
        Assert.Equal("Healthy", await client.GetStringAsync("/health"));
    }

    [Fact]
    public async Task ProductionErrorsDoNotExposeExceptionDetails()
    {
        using var failingApp = factory.WithWebHostBuilder(builder =>
        {
            builder.UseEnvironment("Production");
            // Keep the simulated failure out of the Windows event log.
            builder.ConfigureLogging(logging => logging.ClearProviders().AddConsole());
            builder.ConfigureServices(services =>
                services.AddSingleton<AedService>(_ => throw new InvalidOperationException("Internal test failure")));
        });
        using var client = failingApp.CreateClient();
        using var response = await client.GetAsync("/api/aed");

        Assert.Equal(HttpStatusCode.InternalServerError, response.StatusCode);
        Assert.Equal("application/problem+json", response.Content.Headers.ContentType?.MediaType);
        var body = await response.Content.ReadAsStringAsync();
        Assert.DoesNotContain("Internal test failure", body);
        using var problem = JsonDocument.Parse(body);
        Assert.Equal(500, problem.RootElement.GetProperty("status").GetInt32());
    }

    [Fact]
    public async Task OpenApiIsDevelopmentOnly()
    {
        using var client = factory.CreateClient();
        Assert.Contains("/api/aed", await client.GetStringAsync("/openapi/v1.json"));

        using var production = factory.WithWebHostBuilder(builder => builder.UseEnvironment("Production"));
        using var productionClient = production.CreateClient();
        using var response = await productionClient.GetAsync("/openapi/v1.json");
        Assert.Equal(HttpStatusCode.NotFound, response.StatusCode);
        Assert.Equal("application/problem+json", response.Content.Headers.ContentType?.MediaType);
    }

    [Fact]
    public async Task WaterLevelAnalysisReturnsStatusTrendAndChange()
    {
        using var client = factory.CreateClient();
        using var response = await client.GetAsync(
            "/api/water-level/analysis?previousLevel=100&currentLevel=120&warningLevel=110&alarmLevel=150");

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        using var json = JsonDocument.Parse(await response.Content.ReadAsStringAsync());
        var root = json.RootElement;
        Assert.Equal(100, root.GetProperty("previousLevel").GetDecimal());
        Assert.Equal(120, root.GetProperty("currentLevel").GetDecimal());
        Assert.Equal("warning", root.GetProperty("status").GetString());
        Assert.Equal("Rising", root.GetProperty("trend").GetString());
        Assert.Equal(20, root.GetProperty("change").GetDecimal());
    }

    [Fact]
    public async Task WaterLevelReturnsStationsFromImgw()
    {
        const string imgwJson = """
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
                "stacja": "Przemsza bez danych",
                "rzeka": "Przemsza",
                "wojewodztwo": null,
                "lat": "50.213",
                "lon": "19.200",
                "stan_wody": null,
                "stan_ostrzegawczy": null,
                "stan_alarmowy": null,
                "stan_wody_data_pomiaru": null
              }
            ]
            """;
        var handler = StubHttpMessageHandler.ReturningJson(imgwJson);
        using var app = factory.WithWebHostBuilder(builder =>
        {
            builder.ConfigureServices(services =>
                services.AddSingleton<IHttpClientFactory>(new FakeHttpClientFactory(handler)));
        });
        using var client = app.CreateClient();

        using var response = await client.GetAsync("/api/water-level");

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        Assert.Equal("application/json", response.Content.Headers.ContentType?.MediaType);
        Assert.Equal("utf-8", response.Content.Headers.ContentType?.CharSet);
        Assert.Equal(1, handler.CallCount);

        string text = new UTF8Encoding(false, true).GetString(
            await response.Content.ReadAsByteArrayAsync());
        using var json = JsonDocument.Parse(text);
        var stations = json.RootElement.EnumerateArray().ToArray();
        Assert.Equal(2, stations.Length);
        string[] propertyNames =
        [
            "alarmLevel", "coordinates", "dist", "id", "level", "measuredAt",
            "name", "province", "river", "status", "warningLevel"
        ];
        foreach (var station in stations)
        {
            Assert.Equal(propertyNames,
                station.EnumerateObject().Select(field => field.Name).OrderBy(name => name));
        }

        var przemsza = stations[0];
        Assert.Equal("150150060", przemsza.GetProperty("id").GetString());
        Assert.Equal("unknown", przemsza.GetProperty("status").GetString());
        Assert.Equal(JsonValueKind.Null, przemsza.GetProperty("province").ValueKind);
        Assert.Equal(JsonValueKind.Null, przemsza.GetProperty("level").ValueKind);
        Assert.Equal(JsonValueKind.Null, przemsza.GetProperty("warningLevel").ValueKind);
        Assert.Equal(JsonValueKind.Null, przemsza.GetProperty("alarmLevel").ValueKind);
        Assert.Equal(JsonValueKind.Null, przemsza.GetProperty("measuredAt").ValueKind);
        Assert.Equal([50.213, 19.2],
            przemsza.GetProperty("coordinates").EnumerateArray().Select(value => value.GetDouble()));
        Assert.Equal(2, przemsza.GetProperty("dist").GetInt32());

        var szabelnia = stations[1];
        Assert.Equal("150190070", szabelnia.GetProperty("id").GetString());
        Assert.Equal("Brynica", szabelnia.GetProperty("river").GetString());
        Assert.Equal(29, szabelnia.GetProperty("level").GetInt32());
        Assert.Equal("safe", szabelnia.GetProperty("status").GetString());
        Assert.Equal("2026-12-26 12:50:00", szabelnia.GetProperty("measuredAt").GetString());
        Assert.Equal([50.2594, 19.1367],
            szabelnia.GetProperty("coordinates").EnumerateArray().Select(value => value.GetDouble()));
        Assert.Equal(6, szabelnia.GetProperty("dist").GetInt32());
    }

    [Fact]
    public async Task WaterLevelReturnsBadGatewayWhenImgwFailsWithoutCache()
    {
        var handler = new StubHttpMessageHandler((_, _) =>
            Task.FromResult(new HttpResponseMessage(HttpStatusCode.ServiceUnavailable)));
        using var app = factory.WithWebHostBuilder(builder =>
        {
            builder.ConfigureServices(services =>
                services.AddSingleton<IHttpClientFactory>(new FakeHttpClientFactory(handler)));
        });
        using var client = app.CreateClient();

        using var response = await client.GetAsync("/api/water-level");

        Assert.Equal(HttpStatusCode.BadGateway, response.StatusCode);
        Assert.Equal("application/json", response.Content.Headers.ContentType?.MediaType);
        string body = await response.Content.ReadAsStringAsync();
        Assert.DoesNotContain("ServiceUnavailable", body);
        using var json = JsonDocument.Parse(body);
        Assert.Equal(
            "Water level data is temporarily unavailable.",
            json.RootElement.GetProperty("error").GetString());
    }
}
