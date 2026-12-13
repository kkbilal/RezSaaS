namespace RezSaaS.Modules.Identity.Configuration;

public sealed class IdentitySecurityOptions
{
    public const string SectionName = "Identity";

    public int AuthenticationPermitLimit { get; init; }

    public int AuthenticationWindowMinutes { get; init; }

    public EmailDeliveryMode DeliveryMode { get; init; }

    public int LockoutMinutes { get; init; }

    public int MaxFailedAccessAttempts { get; init; }

    public int PasswordRequiredLength { get; init; }

    public int PasswordRequiredUniqueChars { get; init; }

    public bool RequireConfirmedEmail { get; init; }

    // MFA (TOTP + step-up + recovery) ana anahtari. Guvenli varsayilan: ACIK (true).
    // Yalniz appsettings.Development.json yerel gelistirme icin kapatir; Production'da
    // kapali MFA ile API baslamaz (ProductionReadinessValidator).
    public bool MfaEnabled { get; init; } = true;

    // Kimlik e-postalarindaki (dogrulama, sifre sifirlama) linklerin isaret ettigi public web
    // origin'i (or. https://rezsaas.example). MapIdentityApi'nin API-host'lu linki kullanilmaz.
    // Production'da zorunlu ve https olmalidir; Smtp teslimatta zorunludur.
    public string? PublicWebOrigin { get; init; }

    public void Validate()
    {
        RequirePositiveValue(AuthenticationPermitLimit, nameof(AuthenticationPermitLimit));
        RequirePositiveValue(AuthenticationWindowMinutes, nameof(AuthenticationWindowMinutes));
        RequirePositiveValue(LockoutMinutes, nameof(LockoutMinutes));
        RequirePositiveValue(MaxFailedAccessAttempts, nameof(MaxFailedAccessAttempts));
        RequirePositiveValue(PasswordRequiredLength, nameof(PasswordRequiredLength));
        RequirePositiveValue(PasswordRequiredUniqueChars, nameof(PasswordRequiredUniqueChars));

        if (RequireConfirmedEmail && DeliveryMode == EmailDeliveryMode.Unconfigured)
        {
            throw new InvalidOperationException(
                "An email provider must be configured when confirmed email is required.");
        }

        if (!string.IsNullOrWhiteSpace(PublicWebOrigin) && !IsValidWebOrigin(PublicWebOrigin))
        {
            throw new InvalidOperationException(
                $"Identity configuration value '{nameof(PublicWebOrigin)}' must be an absolute http(s) origin.");
        }

        if (DeliveryMode == EmailDeliveryMode.Smtp && string.IsNullOrWhiteSpace(PublicWebOrigin))
        {
            throw new InvalidOperationException(
                $"Identity configuration value '{nameof(PublicWebOrigin)}' is required for SMTP delivery.");
        }
    }

    public static bool IsValidWebOrigin(string? value)
    {
        return Uri.TryCreate(value?.Trim(), UriKind.Absolute, out Uri? uri)
            && (uri.Scheme == Uri.UriSchemeHttps || uri.Scheme == Uri.UriSchemeHttp)
            && string.IsNullOrEmpty(uri.Query)
            && string.IsNullOrEmpty(uri.Fragment)
            && (uri.AbsolutePath == "/" || uri.AbsolutePath.Length == 0);
    }

    private static void RequirePositiveValue(int value, string propertyName)
    {
        if (value <= 0)
        {
            throw new InvalidOperationException(
                $"Identity configuration value '{propertyName}' must be greater than zero.");
        }
    }
}
