using System.Net;
using System.Text;
using System.Text.Json;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Logging;
using Xunit;

namespace SmartMyslowice.Tests;

public sealed class AirApiTests(WebApplicationFactory<Program> factory)
    : IClassFixture<WebApplicationFactory<Program>>
{
    [Fact]
    public async Task AirReturnsJsonContract()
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
                          "Identyfikator stacji": 101,
                          "Nazwa stacji": "Mysłowice testowe",
                          "WGS84 φ N": "50.2395",
                          "WGS84 λ E": "19.1366",
                          "Nazwa miasta": "Mysłowice",
                          "Ulica": "ul. Testowa 1"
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
                        { "Identyfikator stanowiska": 1001, "Wskaźnik - kod": "PM2.5" }
                      ]
                    }
                    """));
            }

            if (path.EndsWith("/data/getData/1001"))
            {
                return Task.FromResult(StubHttpMessageHandler.JsonResponse("""
                    {
                      "Lista danych pomiarowych": [
                        { "Data": "2026-12-26 14:00:00", "Wartość": 18.7 }
                      ]
                    }
                    """));
            }

            return Task.FromResult(new HttpResponseMessage(HttpStatusCode.NotFound));
        });
        using var app = factory.WithWebHostBuilder(builder =>
        {
            builder.ConfigureAppConfiguration((_, configuration) =>
                configuration.AddInMemoryCollection(
                    new Dictionary<string, string?> { ["AIRLY_API_KEY"] = "" }));
            builder.ConfigureServices(services =>
                services.AddSingleton<IHttpClientFactory>(
                    new FakeHttpClientFactory(handler)));
        });
        using var client = app.CreateClient();

        using var response = await client.GetAsync("/api/air");

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        Assert.Equal("application/json", response.Content.Headers.ContentType?.MediaType);
        Assert.Equal("utf-8", response.Content.Headers.ContentType?.CharSet);
        string text = new UTF8Encoding(false, true).GetString(
            await response.Content.ReadAsByteArrayAsync());
        using var json = JsonDocument.Parse(text);
        var sensors = json.RootElement.EnumerateArray().ToArray();
        var sensor = Assert.Single(sensors);
        string[] propertyNames =
        [
            "address", "city", "id", "name", "pm10", "pm25",
            "quality", "source", "updatedAt"
        ];
        Assert.Equal(propertyNames,
            sensor.EnumerateObject().Select(field => field.Name).OrderBy(name => name));
        Assert.Equal("101", sensor.GetProperty("id").GetString());
        Assert.Equal("Mysłowice testowe", sensor.GetProperty("name").GetString());
        Assert.Equal(19, sensor.GetProperty("pm25").GetInt32());
        Assert.Equal(JsonValueKind.Null, sensor.GetProperty("pm10").ValueKind);
        Assert.Equal("good", sensor.GetProperty("quality").GetString());
        Assert.Equal("2026-12-26 14:00:00",
            sensor.GetProperty("updatedAt").GetString());
        Assert.Equal("gios", sensor.GetProperty("source").GetString());
    }

    [Fact]
    public async Task AirReturnsBadGatewayWhenBothSourcesFail()
    {
        var handler = new StubHttpMessageHandler((_, _) =>
            Task.FromResult(new HttpResponseMessage(
                HttpStatusCode.ServiceUnavailable)));
        using var app = factory.WithWebHostBuilder(builder =>
        {
            builder.ConfigureLogging(logging => logging.ClearProviders());
            builder.ConfigureAppConfiguration((_, configuration) =>
                configuration.AddInMemoryCollection(
                    new Dictionary<string, string?> { ["AIRLY_API_KEY"] = "test-key" }));
            builder.ConfigureServices(services =>
                services.AddSingleton<IHttpClientFactory>(
                    new FakeHttpClientFactory(handler)));
        });
        using var client = app.CreateClient();

        using var response = await client.GetAsync("/api/air");

        Assert.Equal(HttpStatusCode.BadGateway, response.StatusCode);
        Assert.Equal("application/json", response.Content.Headers.ContentType?.MediaType);
        string body = await response.Content.ReadAsStringAsync();
        Assert.DoesNotContain("ServiceUnavailable", body);
        using var json = JsonDocument.Parse(body);
        Assert.Equal(
            "Air quality data is temporarily unavailable.",
            json.RootElement.GetProperty("error").GetString());
    }

    [Theory]
    [InlineData("/api/air-history")]
    [InlineData("/api/air-history?installationId=")]
    [InlineData("/api/air-history?installationId=abc")]
    [InlineData("/api/air-history?installationId=0")]
    [InlineData("/api/air-history?installationId=-5")]
    [InlineData("/api/air-history?installationId=1.5")]
    public async Task AirHistoryReturnsBadRequestForInvalidInstallationId(string path)
    {
        using var client = factory.CreateClient();

        using var response = await client.GetAsync(path);

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        Assert.Equal("application/json", response.Content.Headers.ContentType?.MediaType);
        using var json = JsonDocument.Parse(await response.Content.ReadAsStringAsync());
        Assert.False(string.IsNullOrWhiteSpace(
            json.RootElement.GetProperty("error").GetString()));
    }

    [Fact]
    public async Task AirHistoryReturnsServiceUnavailableWithoutAirlyKey()
    {
        var handler = new StubHttpMessageHandler((_, _) =>
            Task.FromResult(new HttpResponseMessage(HttpStatusCode.NotFound)));
        using var app = factory.WithWebHostBuilder(builder =>
        {
            builder.ConfigureAppConfiguration((_, configuration) =>
                configuration.AddInMemoryCollection(
                    new Dictionary<string, string?> { ["AIRLY_API_KEY"] = "" }));
            builder.ConfigureServices(services =>
                services.AddSingleton<IHttpClientFactory>(
                    new FakeHttpClientFactory(handler)));
        });
        using var client = app.CreateClient();

        using var response = await client.GetAsync(
            "/api/air-history?installationId=555");

        Assert.Equal(HttpStatusCode.ServiceUnavailable, response.StatusCode);
        using var json = JsonDocument.Parse(await response.Content.ReadAsStringAsync());
        Assert.Equal(
            "Air quality history is not configured.",
            json.RootElement.GetProperty("error").GetString());
        Assert.Equal(0, handler.CallCount);
    }

    [Fact]
    public async Task AirHistoryReturnsHistoryJsonContract()
    {
        var handler = new StubHttpMessageHandler((_, _) =>
            Task.FromResult(StubHttpMessageHandler.JsonResponse("""
                {
                  "history": [
                    {
                      "tillDateTime": "2026-12-26T12:00:00Z",
                      "values": [
                        { "name": "PM25", "value": 11.4 },
                        { "name": "PM10", "value": 22.6 }
                      ]
                    }
                  ]
                }
                """)));
        using var app = factory.WithWebHostBuilder(builder =>
        {
            builder.ConfigureAppConfiguration((_, configuration) =>
                configuration.AddInMemoryCollection(
                    new Dictionary<string, string?> { ["AIRLY_API_KEY"] = "test-key" }));
            builder.ConfigureServices(services =>
                services.AddSingleton<IHttpClientFactory>(
                    new FakeHttpClientFactory(handler)));
        });
        using var client = app.CreateClient();

        using var response = await client.GetAsync(
            "/api/air-history?installationId=555");

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        Assert.Equal("application/json", response.Content.Headers.ContentType?.MediaType);
        Assert.Equal("utf-8", response.Content.Headers.ContentType?.CharSet);
        string text = new UTF8Encoding(false, true).GetString(
            await response.Content.ReadAsByteArrayAsync());
        using var json = JsonDocument.Parse(text);
        var points = json.RootElement.EnumerateArray().ToArray();
        var point = Assert.Single(points);
        Assert.Equal(new[] { "pm10", "pm25", "time" },
            point.EnumerateObject().Select(field => field.Name).OrderBy(name => name));
        Assert.Equal("2026-12-26T12:00:00Z", point.GetProperty("time").GetString());
        Assert.Equal(11, point.GetProperty("pm25").GetInt32());
        Assert.Equal(23, point.GetProperty("pm10").GetInt32());
    }

    [Fact]
    public async Task AirHistoryReturnsBadGatewayWhenAirlyFails()
    {
        var handler = new StubHttpMessageHandler((_, _) =>
            Task.FromResult(new HttpResponseMessage(
                HttpStatusCode.ServiceUnavailable)));
        using var app = factory.WithWebHostBuilder(builder =>
        {
            builder.ConfigureLogging(logging => logging.ClearProviders());
            builder.ConfigureAppConfiguration((_, configuration) =>
                configuration.AddInMemoryCollection(
                    new Dictionary<string, string?> { ["AIRLY_API_KEY"] = "test-key" }));
            builder.ConfigureServices(services =>
                services.AddSingleton<IHttpClientFactory>(
                    new FakeHttpClientFactory(handler)));
        });
        using var client = app.CreateClient();

        using var response = await client.GetAsync(
            "/api/air-history?installationId=555");

        Assert.Equal(HttpStatusCode.BadGateway, response.StatusCode);
        string body = await response.Content.ReadAsStringAsync();
        Assert.DoesNotContain("ServiceUnavailable", body);
        using var json = JsonDocument.Parse(body);
        Assert.Equal(
            "Air quality history is temporarily unavailable.",
            json.RootElement.GetProperty("error").GetString());
    }
}
