using System.Net;
using Microsoft.AspNetCore.HttpOverrides;

namespace RezSaaS.Api.Configuration;

/// <summary>
/// Trusted reverse proxies (Next.js server, load balancer) whose X-Forwarded-For/Proto headers
/// are honoured. Without trusted proxies every request behind the web server shares the proxy
/// IP and per-IP rate limits become platform-wide. Empty lists keep the ASP.NET Core loopback
/// defaults (local development); Production requires explicit values.
/// </summary>
public sealed class ForwardedHeadersSecurityOptions
{
    public const string SectionName = "Security:ForwardedHeaders";

    public string[] KnownProxies { get; init; } = [];

    public string[] KnownNetworks { get; init; } = [];

    public int ForwardLimit { get; init; } = 1;

    public bool HasExplicitTrust => KnownProxies.Length > 0 || KnownNetworks.Length > 0;

    public void Apply(ForwardedHeadersOptions options)
    {
        if (ForwardLimit <= 0)
        {
            throw new InvalidOperationException(
                $"'{SectionName}:{nameof(ForwardLimit)}' must be greater than zero.");
        }

        options.ForwardedHeaders = ForwardedHeaders.XForwardedFor | ForwardedHeaders.XForwardedProto;
        options.ForwardLimit = ForwardLimit;

        if (!HasExplicitTrust)
        {
            return;
        }

        options.KnownProxies.Clear();
        options.KnownIPNetworks.Clear();

        foreach (string proxy in KnownProxies)
        {
            if (!IPAddress.TryParse(proxy?.Trim(), out IPAddress? address))
            {
                throw new InvalidOperationException(
                    $"'{SectionName}:{nameof(KnownProxies)}' contains an invalid IP address.");
            }

            options.KnownProxies.Add(address);
        }

        foreach (string network in KnownNetworks)
        {
            if (!System.Net.IPNetwork.TryParse(network?.Trim(), out System.Net.IPNetwork parsedNetwork))
            {
                throw new InvalidOperationException(
                    $"'{SectionName}:{nameof(KnownNetworks)}' contains an invalid CIDR network.");
            }

            options.KnownIPNetworks.Add(parsedNetwork);
        }
    }
}
