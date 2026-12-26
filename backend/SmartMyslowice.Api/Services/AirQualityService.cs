using System.Globalization;
using System.Net;
using System.Text.Json;
using Microsoft.Extensions.Caching.Memory;
using SmartMyslowice.Api.DTOs;
using SmartMyslowice.Api.Models;

namespace SmartMyslowice.Api.Services;

public sealed class AirQualityService
{
    private const double CenterLatitude = 50.2395;
    private const double CenterLongitude = 19.1366;
    private const double MaxGiosDistanceKm = 20;
    private const int MaxGiosStations = 8;
    private const int MaxAirlyInstallations = 10;
    private const int CacheDurationMinutes = 30;
    private const string GiosCacheKey = "AirQuality:Gios";
    private const string GiosLastGoodKey = "AirQuality:Gios:LastGood";
    private const string GiosRateLimitCacheKey = "AirQuality:Gios:RateLimit";
    private const string AirlyCacheKey = "AirQuality:Airly";
    private const string AirlyLastGoodKey = "AirQuality:Airly:LastGood";
    private static readonly TimeSpan DefaultRefreshTimeout = TimeSpan.FromSeconds(12);
    private static readonly TimeSpan AirlyMeasurementTimeout = TimeSpan.FromSeconds(10);

    private readonly GiosClient _giosClient;
    private readonly AirlyClient _airlyClient;
    private readonly IMemoryCache _memoryCache;
    private readonly ILogger<AirQualityService> _logger;
    private readonly SemaphoreSlim _giosRefreshLock = new(1, 1);
    private readonly SemaphoreSlim _airlyRefreshLock = new(1, 1);
    private readonly TimeSpan _refreshTimeout;

    public AirQualityService(
        GiosClient giosClient,
        AirlyClient airlyClient,
        IMemoryCache memoryCache,
        ILogger<AirQualityService> logger)
        : this(giosClient, airlyClient, memoryCache, logger, DefaultRefreshTimeout)
    {
    }

    public AirQualityService(
        GiosClient giosClient,
        AirlyClient airlyClient,
        IMemoryCache memoryCache,
        ILogger<AirQualityService> logger,
        TimeSpan refreshTimeout)
    {
        _giosClient = giosClient;
        _airlyClient = airlyClient;
        _memoryCache = memoryCache;
        _logger = logger;
        _refreshTimeout = refreshTimeout;
    }

    public async Task<List<AirSensorDto>?> GetAirQualityAsync(
        CancellationToken cancellationToken = default)
    {
        Task<List<AirSensorDto>?> giosTask = GetGiosAsync(cancellationToken);
        Task<List<AirSensorDto>?> airlyTask = GetAirlyAsync(cancellationToken);

        await Task.WhenAll(giosTask, airlyTask);

        List<AirSensorDto>? gios = await giosTask;
        List<AirSensorDto>? airly = await airlyTask;

        if (gios == null && airly == null)
        {
            return null;
        }

        List<AirSensorDto> sensors = new();
        if (gios != null)
        {
            sensors.AddRange(gios);
        }

        if (airly != null)
        {
            sensors.AddRange(airly);
        }

        return sensors;
    }

    private async Task<List<AirSensorDto>?> GetGiosAsync(
        CancellationToken cancellationToken)
    {
        if (_memoryCache.TryGetValue(GiosCacheKey, out List<AirSensorDto>? cached)
            && cached != null)
        {
            return cached;
        }

        using CancellationTokenSource timeoutSource =
            CancellationTokenSource.CreateLinkedTokenSource(cancellationToken);
        timeoutSource.CancelAfter(_refreshTimeout);
        CancellationToken refreshToken = timeoutSource.Token;
        bool lockTaken = false;

        try
        {
            await _giosRefreshLock.WaitAsync(refreshToken);
            lockTaken = true;

            if (_memoryCache.TryGetValue(GiosCacheKey, out cached) && cached != null)
            {
                return cached;
            }

            if (IsRateLimited(GiosRateLimitCacheKey))
            {
                _logger.LogWarning("GIOŚ rate limit cooldown is active");
                return GetLastGood(GiosLastGoodKey, "GIOŚ");
            }

            try
            {
                List<GiosStation> stations =
                    await _giosClient.GetStationsAsync(refreshToken);
                GiosFetchResult result =
                    await BuildGiosSensorsAsync(stations, refreshToken);

                if (result.SelectedStations > 0 && result.Sensors.Count == 0)
                {
                    _logger.LogError(
                        "GIOŚ data could not be loaded for any of {StationCount} stations",
                        result.SelectedStations);
                    return GetLastGood(GiosLastGoodKey, "GIOŚ");
                }

                CacheSourceResult(
                    GiosCacheKey,
                    GiosLastGoodKey,
                    result.Sensors,
                    result.FailedStations == 0);

                return result.Sensors;
            }
            catch (RateLimitExceededException exception)
            {
                SetRateLimit(
                    GiosRateLimitCacheKey, "GIOŚ", exception.RetryAfter);
                return GetLastGood(GiosLastGoodKey, "GIOŚ");
            }
            catch (HttpRequestException exception)
            {
                LogHttpFailure("GIOŚ", exception);
                return GetLastGood(GiosLastGoodKey, "GIOŚ");
            }
            catch (OperationCanceledException exception)
                when (!cancellationToken.IsCancellationRequested)
            {
                _logger.LogError(exception, "GIOŚ request timed out");
                return GetLastGood(GiosLastGoodKey, "GIOŚ");
            }
            catch (TimeoutException exception)
            {
                _logger.LogError(exception, "GIOŚ request timed out");
                return GetLastGood(GiosLastGoodKey, "GIOŚ");
            }
            catch (JsonException exception)
            {
                _logger.LogError(exception, "GIOŚ returned invalid JSON");
                return GetLastGood(GiosLastGoodKey, "GIOŚ");
            }
        }
        catch (OperationCanceledException)
            when (!cancellationToken.IsCancellationRequested)
        {
            _logger.LogError("GIOŚ refresh timed out");
            return GetLastGood(GiosLastGoodKey, "GIOŚ");
        }
        finally
        {
            if (lockTaken)
            {
                _giosRefreshLock.Release();
            }
        }
    }

    private async Task<List<AirSensorDto>?> GetAirlyAsync(
        CancellationToken cancellationToken)
    {
        if (_memoryCache.TryGetValue(AirlyCacheKey, out List<AirSensorDto>? cached)
            && cached != null)
        {
            return cached;
        }

        if (!_airlyClient.IsConfigured)
        {
            _logger.LogWarning("AIRLY_API_KEY is not configured; Airly data is skipped");
            return GetLastGood(AirlyLastGoodKey, "Airly");
        }

        using CancellationTokenSource timeoutSource =
            CancellationTokenSource.CreateLinkedTokenSource(cancellationToken);
        timeoutSource.CancelAfter(_refreshTimeout);
        CancellationToken refreshToken = timeoutSource.Token;
        bool lockTaken = false;

        try
        {
            await _airlyRefreshLock.WaitAsync(refreshToken);
            lockTaken = true;

            if (_memoryCache.TryGetValue(AirlyCacheKey, out cached) && cached != null)
            {
                return cached;
            }

            if (IsRateLimited(AirlyClient.RateLimitCacheKey))
            {
                _logger.LogWarning("Airly rate limit cooldown is active");
                return GetLastGood(AirlyLastGoodKey, "Airly");
            }

            try
            {
                List<AirlyInstallation> installations =
                    await _airlyClient.GetNearestInstallationsAsync(
                        CenterLatitude, CenterLongitude, refreshToken);

                List<AirlyInstallation> nearest = installations
                    .Take(MaxAirlyInstallations)
                    .ToList();
                Task<AirSensorDto?>[] tasks = nearest
                    .Select(installation => BuildAirlySensorAsync(
                        installation, refreshToken))
                    .ToArray();
                AirSensorDto?[] results = await Task.WhenAll(tasks);

                int failedInstallations = results
                    .Count(sensor => sensor == null);
                List<AirSensorDto> sensors = results
                    .Where(sensor => sensor != null)
                    .Select(sensor => sensor!)
                    .ToList();

                if (nearest.Count > 0 && sensors.Count == 0)
                {
                    _logger.LogError(
                        "Airly data could not be loaded for any of {InstallationCount} installations",
                        nearest.Count);
                    return GetLastGood(AirlyLastGoodKey, "Airly");
                }

                CacheSourceResult(
                    AirlyCacheKey,
                    AirlyLastGoodKey,
                    sensors,
                    failedInstallations == 0);

                return sensors;
            }
            catch (RateLimitExceededException exception)
            {
                SetRateLimit(
                    AirlyClient.RateLimitCacheKey, "Airly", exception.RetryAfter);
                return GetLastGood(AirlyLastGoodKey, "Airly");
            }
            catch (HttpRequestException exception)
            {
                LogHttpFailure("Airly", exception);
                return GetLastGood(AirlyLastGoodKey, "Airly");
            }
            catch (OperationCanceledException exception)
                when (!cancellationToken.IsCancellationRequested)
            {
                _logger.LogError(exception, "Airly request timed out");
                return GetLastGood(AirlyLastGoodKey, "Airly");
            }
            catch (TimeoutException exception)
            {
                _logger.LogError(exception, "Airly request timed out");
                return GetLastGood(AirlyLastGoodKey, "Airly");
            }
            catch (JsonException exception)
            {
                _logger.LogError(exception, "Airly returned invalid JSON");
                return GetLastGood(AirlyLastGoodKey, "Airly");
            }
        }
        catch (OperationCanceledException)
            when (!cancellationToken.IsCancellationRequested)
        {
            _logger.LogError("Airly refresh timed out");
            return GetLastGood(AirlyLastGoodKey, "Airly");
        }
        finally
        {
            if (lockTaken)
            {
                _airlyRefreshLock.Release();
            }
        }
    }

    private async Task<GiosFetchResult> BuildGiosSensorsAsync(
        List<GiosStation> stations,
        CancellationToken cancellationToken)
    {
        List<(GiosStation Station, double DistanceKm)> nearby = new();

        foreach (GiosStation station in stations)
        {
            if (station.StationId == null)
            {
                continue;
            }

            if (TryParseCoordinate(station.Latitude, out double latitude) == false
                || TryParseCoordinate(station.Longitude, out double longitude) == false)
            {
                continue;
            }

            double distanceKm = GeoDistance.CalculateDistanceKm(
                CenterLatitude, CenterLongitude, latitude, longitude);

            if (distanceKm <= MaxGiosDistanceKm)
            {
                nearby.Add((station, distanceKm));
            }
        }

        List<(GiosStation Station, double DistanceKm)> selected = nearby
            .OrderBy(item => item.DistanceKm)
            .Take(MaxGiosStations)
            .ToList();
        Task<AirSensorDto?>[] tasks = selected
            .Select(item => BuildGiosSensorAsync(item.Station, cancellationToken))
            .ToArray();
        AirSensorDto?[] results = await Task.WhenAll(tasks);

        int failedStations = results.Count(sensor => sensor == null);
        List<AirSensorDto> sensors = results
            .Where(sensor => sensor != null)
            .Select(sensor => sensor!)
            .ToList();

        return new GiosFetchResult(sensors, selected.Count, failedStations);
    }

    private async Task<AirSensorDto?> BuildGiosSensorAsync(
        GiosStation station,
        CancellationToken cancellationToken)
    {
        try
        {
            int stationId = station.StationId!.Value;
            Task<List<GiosSensor>> sensorsTask =
                _giosClient.GetSensorsAsync(stationId, cancellationToken);
            Task<(bool Success, GiosAirIndex? Value)> indexTask =
                TryGetAirIndexAsync(stationId, cancellationToken);

            await Task.WhenAll(sensorsTask, indexTask);

            List<GiosSensor> sensors = await sensorsTask;
            (bool indexSucceeded, GiosAirIndex? index) = await indexTask;

            GiosSensor? pm25Sensor = sensors.FirstOrDefault(
                sensor => sensor.Code == "PM2.5");
            GiosSensor? pm10Sensor = sensors.FirstOrDefault(
                sensor => sensor.Code == "PM10");

            Task<(bool Success, Measurement? Value)> pm25Task =
                pm25Sensor?.SensorId != null
                    ? TryGetLatestMeasurementAsync(
                        pm25Sensor.SensorId.Value, cancellationToken)
                    : Task.FromResult<(bool Success, Measurement? Value)>((true, null));
            Task<(bool Success, Measurement? Value)> pm10Task =
                pm10Sensor?.SensorId != null
                    ? TryGetLatestMeasurementAsync(
                        pm10Sensor.SensorId.Value, cancellationToken)
                    : Task.FromResult<(bool Success, Measurement? Value)>((true, null));

            await Task.WhenAll(pm25Task, pm10Task);

            (bool pm25Succeeded, Measurement? pm25Measurement) = await pm25Task;
            (bool pm10Succeeded, Measurement? pm10Measurement) = await pm10Task;

            int attemptedMeasurements = 0;
            int failedAttempts = 0;
            if (pm25Sensor?.SensorId != null)
            {
                attemptedMeasurements++;
                if (pm25Succeeded == false)
                {
                    failedAttempts++;
                }
            }

            if (pm10Sensor?.SensorId != null)
            {
                attemptedMeasurements++;
                if (pm10Succeeded == false)
                {
                    failedAttempts++;
                }
            }

            if (indexSucceeded == false)
            {
                failedAttempts++;
            }

            if (attemptedMeasurements > 0
                && failedAttempts == attemptedMeasurements + 1)
            {
                _logger.LogWarning(
                    "GIOŚ measurements and index could not be loaded for station {StationId}",
                    stationId);
                return null;
            }

            int? pm25 = AirQualityRules.RoundMeasurement(pm25Measurement?.Value);
            int? pm10 = AirQualityRules.RoundMeasurement(pm10Measurement?.Value);
            string? qualityFromIndex =
                AirQualityRules.IndexValueToQuality(index?.Pm25IndexValue)
                ?? AirQualityRules.IndexValueToQuality(index?.IndexValue);

            return new AirSensorDto
            {
                Id = stationId.ToString(CultureInfo.InvariantCulture),
                Name = station.Name ?? "",
                Address = station.Street ?? "",
                City = station.City ?? "",
                Pm25 = pm25,
                Pm10 = pm10,
                Quality = qualityFromIndex ?? AirQualityRules.Pm25ToQuality(pm25),
                UpdatedAt = index?.CalculatedAt ?? pm25Measurement?.Date,
                Source = "gios"
            };
        }
        catch (OperationCanceledException)
            when (cancellationToken.IsCancellationRequested)
        {
            throw;
        }
        catch (RateLimitExceededException exception)
        {
            SetRateLimit(
                GiosRateLimitCacheKey, "GIOŚ", exception.RetryAfter);
            return null;
        }
        catch (Exception exception) when (IsUpstreamFailure(exception))
        {
            _logger.LogWarning(exception,
                "GIOŚ data for station {StationId} could not be loaded",
                station.StationId);
            return null;
        }
    }

    private async Task<(bool Success, GiosAirIndex? Value)> TryGetAirIndexAsync(
        int stationId,
        CancellationToken cancellationToken)
    {
        try
        {
            GiosAirIndex? index = await _giosClient.GetAirIndexAsync(
                stationId, cancellationToken);
            return (true, index);
        }
        catch (OperationCanceledException)
            when (cancellationToken.IsCancellationRequested)
        {
            throw;
        }
        catch (RateLimitExceededException exception)
        {
            SetRateLimit(
                GiosRateLimitCacheKey, "GIOŚ", exception.RetryAfter);
            return (false, null);
        }
        catch (Exception exception) when (IsUpstreamFailure(exception))
        {
            return (false, null);
        }
    }

    private async Task<(bool Success, Measurement? Value)> TryGetLatestMeasurementAsync(
        int sensorId,
        CancellationToken cancellationToken)
    {
        try
        {
            List<GiosMeasurement> measurements =
                await _giosClient.GetMeasurementsAsync(
                    sensorId, cancellationToken);
            GiosMeasurement? latest = measurements.FirstOrDefault(
                measurement => measurement.Value != null);

            return (true, latest == null
                ? null
                : new Measurement(latest.Value!.Value, latest.Date));
        }
        catch (OperationCanceledException)
            when (cancellationToken.IsCancellationRequested)
        {
            throw;
        }
        catch (RateLimitExceededException exception)
        {
            SetRateLimit(
                GiosRateLimitCacheKey, "GIOŚ", exception.RetryAfter);
            return (false, null);
        }
        catch (Exception exception) when (IsUpstreamFailure(exception))
        {
            return (false, null);
        }
    }

    private async Task<AirSensorDto?> BuildAirlySensorAsync(
        AirlyInstallation installation,
        CancellationToken cancellationToken)
    {
        try
        {
            AirlyMeasurements? measurements =
                await _airlyClient.GetMeasurementsAsync(
                    installation.Id, AirlyMeasurementTimeout, cancellationToken);
            AirlyCurrent? current = measurements?.Current;

            if (current == null)
            {
                _logger.LogWarning(
                    "Airly returned no current measurements for installation {InstallationId}",
                    installation.Id);
                return null;
            }

            int? pm25 = GetAirlyValue(current.Values, "PM25");
            int? pm10 = GetAirlyValue(current.Values, "PM10");
            string? level = current.Indexes?.FirstOrDefault()?.Level;
            AirlyAddress? address = installation.Address;

            return new AirSensorDto
            {
                Id = $"airly-{installation.Id}",
                Name = JoinParts(
                    address?.DisplayAddress1, address?.DisplayAddress2, ", "),
                Address = JoinParts(address?.Street, address?.Number, " "),
                City = address?.City ?? "",
                Pm25 = pm25,
                Pm10 = pm10,
                Quality = AirQualityRules.AirlyLevelToQuality(level, pm25),
                UpdatedAt = FormatAirlyTime(current.TillDateTime),
                Source = "airly"
            };
        }
        catch (OperationCanceledException)
            when (cancellationToken.IsCancellationRequested)
        {
            throw;
        }
        catch (RateLimitExceededException exception)
        {
            SetRateLimit(
                AirlyClient.RateLimitCacheKey, "Airly", exception.RetryAfter);
            return null;
        }
        catch (Exception exception) when (IsUpstreamFailure(exception))
        {
            _logger.LogWarning(exception,
                "Airly data for installation {InstallationId} could not be loaded",
                installation.Id);
            return null;
        }
    }

    private void CacheSourceResult(
        string cacheKey,
        string lastGoodKey,
        List<AirSensorDto> sensors,
        bool isCompleteSuccess)
    {
        _memoryCache.Set(cacheKey, sensors,
            TimeSpan.FromMinutes(CacheDurationMinutes));

        if (isCompleteSuccess
            || _memoryCache.TryGetValue(lastGoodKey, out _) == false)
        {
            _memoryCache.Set(lastGoodKey, sensors);
        }
    }

    private List<AirSensorDto>? GetLastGood(string cacheKey, string source)
    {
        if (_memoryCache.TryGetValue(cacheKey, out List<AirSensorDto>? lastGood)
            && lastGood != null)
        {
            _logger.LogWarning(
                "Returning last cached {Source} air quality data after failure",
                source);
            return lastGood;
        }

        return null;
    }

    private bool IsRateLimited(string cacheKey)
    {
        return _memoryCache.TryGetValue(cacheKey, out _);
    }

    private void SetRateLimit(
        string cacheKey,
        string source,
        TimeSpan? retryAfter)
    {
        if (IsRateLimited(cacheKey))
        {
            return;
        }

        TimeSpan cooldown = retryAfter is { } value && value > TimeSpan.Zero
            ? value
            : RateLimitExceededException.DefaultCooldown;

        _memoryCache.Set(cacheKey, true, cooldown);
        _logger.LogWarning(
            "{Source} rate limit exceeded (HTTP 429); pausing requests for {Seconds} seconds",
            source,
            (int)Math.Ceiling(cooldown.TotalSeconds));
    }

    private void LogHttpFailure(string source, HttpRequestException exception)
    {
        if (exception.StatusCode == HttpStatusCode.TooManyRequests)
        {
            _logger.LogWarning(exception,
                "{Source} rate limit exceeded (HTTP 429)", source);
            return;
        }

        _logger.LogError(exception, "{Source} returned an HTTP error", source);
    }

    private static bool IsUpstreamFailure(Exception exception)
    {
        return exception is HttpRequestException
            or JsonException
            or OperationCanceledException
            or TimeoutException;
    }

    private static bool TryParseCoordinate(string? text, out double value)
    {
        if (double.TryParse(text, NumberStyles.Float,
            CultureInfo.InvariantCulture, out value) == false)
        {
            return false;
        }

        return double.IsFinite(value);
    }

    private static int? GetAirlyValue(List<AirlyValue>? values, string name)
    {
        double? value = values?
            .FirstOrDefault(item => item.Name == name)?.Value;

        return AirQualityRules.RoundMeasurement(value);
    }

    private static string JoinParts(string? first, string? second, string separator)
    {
        List<string> parts = new();

        if (string.IsNullOrEmpty(first) == false)
        {
            parts.Add(first);
        }

        if (string.IsNullOrEmpty(second) == false)
        {
            parts.Add(second);
        }

        return string.Join(separator, parts);
    }

    private static string? FormatAirlyTime(string? value)
    {
        if (string.IsNullOrEmpty(value))
        {
            return null;
        }

        string formatted = value.Replace('T', ' ');
        return formatted.Length > 16 ? formatted[..16] : formatted;
    }

    private sealed record GiosFetchResult(
        List<AirSensorDto> Sensors,
        int SelectedStations,
        int FailedStations);

    private sealed record Measurement(double Value, string? Date);
}
