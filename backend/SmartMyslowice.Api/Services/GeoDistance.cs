namespace SmartMyslowice.Api.Services;

public static class GeoDistance
{
    private const double EarthRadiusKm = 6371;

    public static double ConvertDegreesToRadians(double degrees)
    {
        return degrees * Math.PI / 180;
    }

    public static double CalculateDistanceKm(
        double latitude1,
        double longitude1,
        double latitude2,
        double longitude2)
    {
        double latitudeDifference = latitude2 - latitude1;
        double longitudeDifference = longitude2 - longitude1;

        double latitudeRadians = ConvertDegreesToRadians(latitudeDifference);
        double longitudeRadians = ConvertDegreesToRadians(longitudeDifference);

        double latitude1Radians = ConvertDegreesToRadians(latitude1);
        double latitude2Radians = ConvertDegreesToRadians(latitude2);

        double a = Math.Pow(Math.Sin(latitudeRadians / 2), 2)
            + Math.Cos(latitude1Radians)
            * Math.Cos(latitude2Radians)
            * Math.Pow(Math.Sin(longitudeRadians / 2), 2);

        a = Math.Clamp(a, 0, 1);

        double c = 2 * Math.Atan2(Math.Sqrt(a), Math.Sqrt(1 - a));

        return EarthRadiusKm * c;
    }
}
