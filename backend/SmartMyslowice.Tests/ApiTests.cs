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
}
