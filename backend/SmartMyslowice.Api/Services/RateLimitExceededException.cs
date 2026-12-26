using System.Net;
using System.Net.Http.Headers;

namespace SmartMyslowice.Api.Services;

public sealed class RateLimitExceededException : HttpRequestException
{
    public static readonly TimeSpan DefaultCooldown = TimeSpan.FromMinutes(5);

    public TimeSpan? RetryAfter { get; }

    private RateLimitExceededException(string message, TimeSpan? retryAfter)
        : base(message, null, HttpStatusCode.TooManyRequests)
    {
        RetryAfter = retryAfter;
    }

    public static RateLimitExceededException FromResponse(
        string source,
        HttpResponseMessage response)
    {
        TimeSpan? retryAfter = null;
        RetryConditionHeaderValue? header = response.Headers.RetryAfter;

        if (header?.Delta != null)
        {
            retryAfter = header.Delta;
        }
        else if (header?.Date != null)
        {
            retryAfter = header.Date - DateTimeOffset.UtcNow;
        }

        if (retryAfter != null && retryAfter <= TimeSpan.Zero)
        {
            retryAfter = null;
        }

        return new RateLimitExceededException(
            $"{source} rate limit exceeded (HTTP 429)", retryAfter);
    }
}
