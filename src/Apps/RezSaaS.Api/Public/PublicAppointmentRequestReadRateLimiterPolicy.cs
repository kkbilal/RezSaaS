using System.Security.Claims;
using System.Threading.RateLimiting;
using Microsoft.AspNetCore.RateLimiting;

namespace RezSaaS.Api.PublicApi;

/// <summary>
/// Musterinin KENDI talep listesi/detayi ve talep/randevu iptali icin rate limit politikasi
/// (RTA-09). Booking-create (slot spam) politikasindan ayridir ve daha gevsektir; boylece
/// birkac create denemesi musterinin iptal etmesini engellemez. Partition: IP + kullanici.
/// </summary>
/// <remarks>
/// Endpoint'e dogrudan instance olarak baglanir (<c>RequireRateLimiting(policy)</c>);
/// global reddetme davranisi (<c>RejectionStatusCode</c>/<c>OnRejected</c>) aynen gecerlidir.
/// </remarks>
public sealed class PublicAppointmentRequestReadRateLimiterPolicy : IRateLimiterPolicy<string>
{
    public const int PermitLimit = 120;

    public static readonly TimeSpan Window = TimeSpan.FromMinutes(1);

    public Func<OnRejectedContext, CancellationToken, ValueTask>? OnRejected => null;

    public RateLimitPartition<string> GetPartition(HttpContext httpContext)
    {
        string remoteIpAddress = httpContext.Connection.RemoteIpAddress?.ToString() ?? "unknown";
        string userId = httpContext.User.FindFirst("sub")?.Value
            ?? httpContext.User.FindFirst(ClaimTypes.NameIdentifier)?.Value
            ?? "anonymous";

        return RateLimitPartition.GetFixedWindowLimiter(
            $"customer-booking-read:{remoteIpAddress}:{userId}",
            _ => new FixedWindowRateLimiterOptions
            {
                PermitLimit = PermitLimit,
                QueueLimit = 0,
                Window = Window,
            });
    }
}
