using System.Text.Json;
using Microsoft.Extensions.Caching.Memory;
using SmartMyslowice.Api.DTOs;
using SmartMyslowice.Api.Models;

namespace SmartMyslowice.Api.Services;

public sealed class AirHistoryService
{
    private const int CacheDurationMinutes = 10;
    private const int LastGoodDurationHours = 24;
    private const int MaxCachedInstallations = 32;
    private static readonly TimeSpan RequestTimeout = TimeSpan.FromSeconds(10);
    private static readonly TimeSpan RefreshTimeout = TimeSpan.FromSeconds(12);

    private readonly AirlyClient _airlyClient;
    private readonly IMemoryCache _memoryCache;
    private readonly ILogger<AirHistoryService> _logger;
    private readonly SemaphoreSlim _refreshLock = new(1, 1);
    private readonly LinkedList<int> _cachedInstallations = new();

    public AirHistoryService(
        AirlyClient airlyClient,
        IMemoryCache memoryCache,
        ILogger<AirHistoryService> logger)
    {
        _airlyClient = airlyClient;
        _memoryCache = memoryCache;
        _logger = logger;
    }

    public async Task<AirHistoryResult> GetHistoryAsync(
        int installationId,
        CancellationToken cancellationToken = default)
    {
        string cacheKey = CacheKey(installationId);
        string lastGoodKey = LastGoodKey(installationId);

        if (_memoryCache.TryGetValue(cacheKey,
            out List<AirHistoryPointDto>? cached) && cached != null)
        {
            return new AirHistoryResult(AirHistoryStatus.Ok, cached);
        }

        if (!_airlyClient.IsConfigured)
        {
            _logger.LogWarning(
                "AIRLY_API_KEY is not configured; air history is unavailable");
            return new AirHistoryResult(AirHistoryStatus.NotConfigured, null);
        }

        using CancellationTokenSource timeoutSource =
            CancellationTokenSource.CreateLinkedTokenSource(cancellationToken);
        timeoutSource.CancelAfter(RefreshTimeout);
        CancellationToken refreshToken = timeoutSource.Token;
        bool lockTaken = false;

        try
        {
            await _refreshLock.WaitAsync(refreshToken);
            lockTaken = true;

            if (_memoryCache.TryGetValue(cacheKey, out cached) && cached != null)
            {
                return new AirHistoryResult(AirHistoryStatus.Ok, cached);
            }

            if (_memoryCache.TryGetValue(AirlyClient.RateLimitCacheKey, out _))
            {
                _logger.LogWarning("Airly rate limit cooldown is active");
                return GetLastGood(lastGoodKey);
            }

            try
            {
                AirlyMeasurements? measurements =
                    await _airlyClient.GetMeasurementsAsync(
                        installationId, RequestTimeout, refreshToken);
                List<AirHistoryPointDto>? points = BuildHistory(measurements);

                if (points == null)
                {
                    _logger.LogError(
                        "Airly returned an incomplete air history response");
                    return GetLastGood(lastGoodKey);
                }

                StoreHistory(installationId, cacheKey, lastGoodKey, points);
                return new AirHistoryResult(AirHistoryStatus.Ok, points);
            }
            catch (RateLimitExceededException exception)
            {
                SetRateLimit("Airly", exception.RetryAfter);
                return GetLastGood(lastGoodKey);
            }
            catch (HttpRequestException exception)
            {
                _logger.LogError(exception, "Airly returned an HTTP error");
                return GetLastGood(lastGoodKey);
            }
            catch (OperationCanceledException exception)
                when (!cancellationToken.IsCancellationRequested)
            {
                _logger.LogError(exception, "Airly request timed out");
                return GetLastGood(lastGoodKey);
            }
            catch (TimeoutException exception)
            {
                _logger.LogError(exception, "Airly request timed out");
                return GetLastGood(lastGoodKey);
            }
            catch (JsonException exception)
            {
                _logger.LogError(exception, "Airly returned invalid JSON");
                return GetLastGood(lastGoodKey);
            }
        }
        catch (OperationCanceledException)
            when (!cancellationToken.IsCancellationRequested)
        {
            _logger.LogError("Air history refresh timed out");
            return GetLastGood(lastGoodKey);
        }
        finally
        {
            if (lockTaken)
            {
                _refreshLock.Release();
            }
        }
    }

    private static List<AirHistoryPointDto>? BuildHistory(
        AirlyMeasurements? measurements)
    {
        if (measurements?.History == null)
        {
            return null;
        }

        List<AirHistoryPointDto> points = new();

        foreach (AirlyHistoryEntry entry in measurements.History)
        {
            if (entry == null)
            {
                continue;
            }

            points.Add(new AirHistoryPointDto
            {
                Time = entry.TillDateTime ?? entry.FromDateTime,
                Pm25 = GetValue(entry.Values, "PM25"),
                Pm10 = GetValue(entry.Values, "PM10")
            });
        }

        return points;
    }

    private static int? GetValue(List<AirlyValue>? values, string name)
    {
        double? value = values?
            .FirstOrDefault(item => item.Name == name)?.Value;

        return AirQualityRules.RoundMeasurement(value);
    }

    private void StoreHistory(
        int installationId,
        string cacheKey,
        string lastGoodKey,
        List<AirHistoryPointDto> points)
    {
        _memoryCache.Set(cacheKey, points,
            TimeSpan.FromMinutes(CacheDurationMinutes));
        _memoryCache.Set(lastGoodKey, points,
            TimeSpan.FromHours(LastGoodDurationHours));

        _cachedInstallations.Remove(installationId);
        _cachedInstallations.AddLast(installationId);

        while (_cachedInstallations.Count > MaxCachedInstallations)
        {
            int evictedId = _cachedInstallations.First!.Value;
            _cachedInstallations.RemoveFirst();
            _memoryCache.Remove(CacheKey(evictedId));
            _memoryCache.Remove(LastGoodKey(evictedId));
        }
    }

    private AirHistoryResult GetLastGood(string cacheKey)
    {
        if (_memoryCache.TryGetValue(cacheKey,
            out List<AirHistoryPointDto>? lastGood) && lastGood != null)
        {
            _logger.LogWarning(
                "Returning last cached air history after Airly failure");
            return new AirHistoryResult(AirHistoryStatus.Ok, lastGood);
        }

        return new AirHistoryResult(AirHistoryStatus.Unavailable, null);
    }

    private void SetRateLimit(string source, TimeSpan? retryAfter)
    {
        if (_memoryCache.TryGetValue(AirlyClient.RateLimitCacheKey, out _))
        {
            return;
        }

        TimeSpan cooldown = retryAfter is { } value && value > TimeSpan.Zero
            ? value
            : RateLimitExceededException.DefaultCooldown;

        _memoryCache.Set(AirlyClient.RateLimitCacheKey, true, cooldown);
        _logger.LogWarning(
            "{Source} rate limit exceeded (HTTP 429); pausing requests for {Seconds} seconds",
            source,
            (int)Math.Ceiling(cooldown.TotalSeconds));
    }

    private static string CacheKey(int installationId)
    {
        return $"AirHistory:{installationId}";
    }

    private static string LastGoodKey(int installationId)
    {
        return $"{CacheKey(installationId)}:LastGood";
    }
}
