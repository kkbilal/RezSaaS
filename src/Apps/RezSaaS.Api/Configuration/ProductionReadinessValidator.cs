using RezSaaS.Modules.Identity.Configuration;

namespace RezSaaS.Api.Configuration;

/// <summary>
/// Production-only startup fail-fast. A misconfigured deploy must not start "healthy" and then
/// silently reject every browser mutation, skip MFA or never deliver confirmation e-mails.
/// Error messages name configuration keys only; values are never printed.
/// </summary>
public static class ProductionReadinessValidator
{
    public static void Validate(IConfiguration configuration)
    {
        List<string> errors = [];

        UnsafeRequestOriginOptions originOptions =
            configuration.GetSection(UnsafeRequestOriginOptions.SectionName)
                .Get<UnsafeRequestOriginOptions>()
            ?? new UnsafeRequestOriginOptions();

        if (originOptions.AllowedOrigins.Length == 0)
        {
            errors.Add($"'{UnsafeRequestOriginOptions.SectionName}:AllowedOrigins' must contain at least one origin.");
        }
        else if (originOptions.AllowedOrigins.Any(origin => !IsHttpsOrigin(origin)))
        {
            errors.Add($"'{UnsafeRequestOriginOptions.SectionName}:AllowedOrigins' must contain only absolute https origins.");
        }

        IdentitySecurityOptions identityOptions =
            configuration.GetSection(IdentitySecurityOptions.SectionName)
                .Get<IdentitySecurityOptions>()
            ?? new IdentitySecurityOptions();

        if (identityOptions.DeliveryMode != EmailDeliveryMode.Smtp)
        {
            errors.Add("'Identity:DeliveryMode' must be 'Smtp'.");
        }

        if (!identityOptions.RequireConfirmedEmail)
        {
            errors.Add("'Identity:RequireConfirmedEmail' must be true.");
        }

        if (!IsHttpsOrigin(identityOptions.PublicWebOrigin))
        {
            errors.Add("'Identity:PublicWebOrigin' must be an absolute https origin.");
        }

        if (!identityOptions.MfaEnabled)
        {
            errors.Add("'Identity:MfaEnabled' must be true.");
        }

        ForwardedHeadersSecurityOptions forwardedHeadersOptions =
            configuration.GetSection(ForwardedHeadersSecurityOptions.SectionName)
                .Get<ForwardedHeadersSecurityOptions>()
            ?? new ForwardedHeadersSecurityOptions();

        if (!forwardedHeadersOptions.HasExplicitTrust)
        {
            errors.Add(
                $"'{ForwardedHeadersSecurityOptions.SectionName}:KnownProxies' or ':KnownNetworks' must be configured.");
        }

        if (errors.Count > 0)
        {
            throw new InvalidOperationException(
                "Production configuration is not launch-ready: " + string.Join(" ", errors));
        }
    }

    private static bool IsHttpsOrigin(string? value)
    {
        return IdentitySecurityOptions.IsValidWebOrigin(value)
            && value!.Trim().StartsWith("https://", StringComparison.OrdinalIgnoreCase);
    }
}
