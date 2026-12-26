using System.Globalization;
using System.Net;
using System.Net.Http.Json;
using SmartMyslowice.Api.Models;

namespace SmartMyslowice.Api.Services;

public sealed class AirlyClient
{
    public const string RateLimitCacheKey = "Airly:RateLimit";
    private const string BaseUrl = "https://airapi.airly.eu/v2";
    private static readonly TimeSpan RequestTimeout = TimeSpan.FromSeconds(10);
    private readonly IHttpClientFactory _httpClientFactory;
    private readonly IConfiguration _configuration;
    private readonly SemaphoreSlim _requestLimit = new(4, 4);

    public AirlyClient(
        IHttpClientFactory httpClientFactory,
        IConfiguration configuration)
    {
        _httpClientFactory = httpClientFactory;
        _configuration = configuration;
    }

    public bool IsConfigured =>
        !string.IsNullOrWhiteSpace(_configuration["AIRLY_API_KEY"]);

    public async Task<List<AirlyInstallation>> GetNearestInstallationsAsync(
        double latitude,
        double longitude,
        CancellationToken cancellationToken)
    {
        string path = "/installations/nearest"
            + $"?lat={latitude.ToString(CultureInfo.InvariantCulture)}"
            + $"&lng={longitude.ToString(CultureInfo.InvariantCulture)}"
            + "&maxDistanceKM=5&maxResults=10";

        List<AirlyInstallation>? installations =
            await GetAsync<List<AirlyInstallation>>(
                path, RequestTimeout, cancellationToken);

        return installations ?? new List<AirlyInstallation>();
    }

    public async Task<AirlyMeasurements?> GetMeasurementsAsync(
        int installationId,
        TimeSpan timeout,
        CancellationToken cancellationToken)
    {
        return await GetAsync<AirlyMeasurements>(
            $"/measurements/installation?installationId={installationId}",
            timeout,
            cancellationToken);
    }

    private async Task<T?> GetAsync<T>(
        string path,
        TimeSpan timeout,
        CancellationToken cancellationToken)
    {
        string apiKey = _configuration["AIRLY_API_KEY"]
            ?? throw new InvalidOperationException("AIRLY_API_KEY is not configured.");

        using var timeoutSource = CancellationTokenSource.CreateLinkedTokenSource(
            cancellationToken);
        timeoutSource.CancelAfter(timeout);

        await _requestLimit.WaitAsync(timeoutSource.Token);

        try
        {
            HttpClient client = _httpClientFactory.CreateClient();
            using HttpRequestMessage request = new(HttpMethod.Get, BaseUrl + path);
            request.Headers.TryAddWithoutValidation("apikey", apiKey);
            request.Headers.TryAddWithoutValidation("Accept-Language", "pl");

            using HttpResponseMessage response = await client.SendAsync(
                request, timeoutSource.Token);
            if (response.StatusCode == HttpStatusCode.TooManyRequests)
            {
                throw RateLimitExceededException.FromResponse("Airly", response);
            }

            response.EnsureSuccessStatusCode();

            return await response.Content.ReadFromJsonAsync<T>(timeoutSource.Token);
        }
        finally
        {
            _requestLimit.Release();
        }
    }
}
