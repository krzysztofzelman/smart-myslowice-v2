using Microsoft.Extensions.DependencyInjection;
using SmartMyslowice.Api.Services;
using Xunit;

namespace SmartMyslowice.Tests;

public class WaterLevelServiceTests
{
    [Fact]
    public void CalculateDistanceKm_SameCoordinates_ReturnsZero()
    {
        var services = new ServiceCollection();
        services.AddHttpClient();

        using var provider = services.BuildServiceProvider();

        var factory = provider.GetRequiredService<IHttpClientFactory>();
        ImgwClient imgwClient = new ImgwClient(factory);
        WaterLevelService service = new WaterLevelService(imgwClient);

        double result = service.CalculateDistanceKm(50, 19, 50, 19);

        Assert.Equal(0.0, result);
    }

    [Fact]
    public void IsStationInRange_ValidDistance_ReturnsTrue()
    {
        var services = new ServiceCollection();
        services.AddHttpClient();

        using var provider = services.BuildServiceProvider();

        var factory = provider.GetRequiredService<IHttpClientFactory>();
        ImgwClient imgwClient = new ImgwClient(factory);
        WaterLevelService service = new WaterLevelService(imgwClient);

        bool result = service.IsStationInRange(30);

        Assert.True(result);
    }
}