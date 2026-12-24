using SmartMyslowice.Api.Services;
using Xunit;

namespace SmartMyslowice.Tests;

public class WaterLevelServiceTests
{
    [Fact]
    public void CalculateDistanceKm_SameCoordinates_ReturnsZero()
    {
        WaterLevelService service = new WaterLevelService();

        double result = service.CalculateDistanceKm(50, 19, 50, 19);

        Assert.Equal(0.0, result);
    }

    [Fact]
    public void IsStationInRange_ValidDistance_ReturnsTrue()
    {
        WaterLevelService service = new WaterLevelService();

        bool result = service.IsStationInRange(30);

        Assert.True(result);
    }
}