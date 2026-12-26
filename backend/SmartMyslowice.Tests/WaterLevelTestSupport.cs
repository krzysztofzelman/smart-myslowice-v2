using System.Net;
using System.Text;
using Microsoft.Extensions.Caching.Memory;
using Microsoft.Extensions.Logging;
using Microsoft.Extensions.Logging.Abstractions;
using Microsoft.Extensions.Primitives;
using SmartMyslowice.Api.Services;

namespace SmartMyslowice.Tests;

internal sealed class StubHttpMessageHandler(
    Func<HttpRequestMessage, CancellationToken, Task<HttpResponseMessage>> send)
    : HttpMessageHandler
{
    public int CallCount { get; private set; }

    protected override Task<HttpResponseMessage> SendAsync(
        HttpRequestMessage request,
        CancellationToken cancellationToken)
    {
        CallCount++;
        return send(request, cancellationToken);
    }

    public static HttpResponseMessage JsonResponse(
        string json,
        HttpStatusCode status = HttpStatusCode.OK)
    {
        return new HttpResponseMessage(status)
        {
            Content = new StringContent(json, Encoding.UTF8, "application/json")
        };
    }

    public static StubHttpMessageHandler ReturningJson(string json)
    {
        return new StubHttpMessageHandler((_, _) =>
            Task.FromResult(JsonResponse(json)));
    }
}

internal sealed class FakeHttpClientFactory(HttpMessageHandler handler)
    : IHttpClientFactory
{
    public HttpClient CreateClient(string name)
    {
        return new HttpClient(handler, disposeHandler: false);
    }
}

internal static class WaterLevelTestSupport
{
    public static WaterLevelService CreateService(
        StubHttpMessageHandler handler,
        IMemoryCache? cache = null,
        ILogger<WaterLevelService>? logger = null)
    {
        ImgwClient imgwClient = new ImgwClient(new FakeHttpClientFactory(handler));

        return new WaterLevelService(
            imgwClient,
            cache ?? new MemoryCache(new MemoryCacheOptions()),
            logger ?? NullLogger<WaterLevelService>.Instance);
    }
}

internal sealed class FakeMemoryCache : IMemoryCache
{
    private readonly Dictionary<object, CacheItem> items = new();
    private DateTimeOffset now = DateTimeOffset.UtcNow;

    public void Advance(TimeSpan duration)
    {
        now = now.Add(duration);
    }

    public bool TryGetValue(object key, out object? value)
    {
        value = null;

        if (!items.TryGetValue(key, out CacheItem? item))
        {
            return false;
        }

        if (item.ExpiresAt.HasValue && item.ExpiresAt.Value <= now)
        {
            items.Remove(key);
            return false;
        }

        value = item.Value;
        return true;
    }

    public ICacheEntry CreateEntry(object key)
    {
        return new FakeCacheEntry(this, key);
    }

    public void Remove(object key)
    {
        items.Remove(key);
    }

    public void Dispose()
    {
    }

    private sealed record CacheItem(object Value, DateTimeOffset? ExpiresAt);

    private sealed class FakeCacheEntry(FakeMemoryCache cache, object key) : ICacheEntry
    {
        public object Key { get; } = key;
        public object? Value { get; set; }
        public DateTimeOffset? AbsoluteExpiration { get; set; }
        public TimeSpan? AbsoluteExpirationRelativeToNow { get; set; }
        public TimeSpan? SlidingExpiration { get; set; }
        public IList<IChangeToken> ExpirationTokens { get; } = new List<IChangeToken>();
        public IList<PostEvictionCallbackRegistration> PostEvictionCallbacks { get; }
            = new List<PostEvictionCallbackRegistration>();
        public CacheItemPriority Priority { get; set; }
        public long? Size { get; set; }

        public void Dispose()
        {
            DateTimeOffset? expiresAt = null;

            if (AbsoluteExpiration.HasValue)
            {
                expiresAt = AbsoluteExpiration;
            }
            else if (AbsoluteExpirationRelativeToNow.HasValue)
            {
                expiresAt = cache.now.Add(AbsoluteExpirationRelativeToNow.Value);
            }
            else if (SlidingExpiration.HasValue)
            {
                expiresAt = cache.now.Add(SlidingExpiration.Value);
            }

            cache.items[Key] = new CacheItem(Value!, expiresAt);
        }
    }
}
