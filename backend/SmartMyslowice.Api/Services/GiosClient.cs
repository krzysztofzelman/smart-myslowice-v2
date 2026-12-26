using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using SmartMyslowice.Api.Models;

namespace SmartMyslowice.Api.Services;

public sealed class GiosClient
{
    private const string BaseUrl = "https://api.gios.gov.pl/pjp-api/v1/rest";
    private static readonly TimeSpan RequestTimeout = TimeSpan.FromSeconds(10);
    private readonly IHttpClientFactory _httpClientFactory;
    private readonly SemaphoreSlim _requestLimit = new(4, 4);

    public GiosClient(IHttpClientFactory httpClientFactory)
    {
        _httpClientFactory = httpClientFactory;
    }

    public async Task<List<GiosStation>> GetStationsAsync(
        CancellationToken cancellationToken)
    {
        GiosStationList? response = await GetAsync<GiosStationList>(
            "/station/findAll?size=500&page=0", cancellationToken);
        return response?.Stations ?? new List<GiosStation>();
    }

    public async Task<List<GiosSensor>> GetSensorsAsync(
        int stationId,
        CancellationToken cancellationToken)
    {
        GiosSensorList? response = await GetAsync<GiosSensorList>(
            $"/station/sensors/{stationId}", cancellationToken);
        return response?.Sensors ?? new List<GiosSensor>();
    }

    public async Task<GiosAirIndex?> GetAirIndexAsync(
        int stationId,
        CancellationToken cancellationToken)
    {
        GiosAirIndexResponse? response = await GetAsync<GiosAirIndexResponse>(
            $"/aqindex/getIndex/{stationId}", cancellationToken);
        return response?.AirIndex;
    }

    public async Task<List<GiosMeasurement>> GetMeasurementsAsync(
        int sensorId,
        CancellationToken cancellationToken)
    {
        GiosMeasurementList? response = await GetAsync<GiosMeasurementList>(
            $"/data/getData/{sensorId}", cancellationToken);
        return response?.Measurements ?? new List<GiosMeasurement>();
    }

    private async Task<T?> GetAsync<T>(string path, CancellationToken cancellationToken)
    {
        using var timeout = CancellationTokenSource.CreateLinkedTokenSource(
            cancellationToken);
        timeout.CancelAfter(RequestTimeout);

        await _requestLimit.WaitAsync(timeout.Token);

        try
        {
            HttpClient client = _httpClientFactory.CreateClient();
            using HttpResponseMessage response = await client.GetAsync(
                BaseUrl + path, timeout.Token);
            if (response.StatusCode == HttpStatusCode.TooManyRequests)
            {
                throw RateLimitExceededException.FromResponse("GIOŚ", response);
            }

            response.EnsureSuccessStatusCode();
            return await response.Content.ReadFromJsonAsync<T>(timeout.Token);
        }
        finally
        {
            _requestLimit.Release();
        }
    }
}
