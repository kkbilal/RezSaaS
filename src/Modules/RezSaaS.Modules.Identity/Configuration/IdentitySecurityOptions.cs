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

    // MFA (TOTP + step-up + recovery) ana anahtari. KAPALI (false) iken: admin/isletme uclari
    // step-up ISTEMEZ (policy gate) ve login sade sifreyle gecer (hesap 2FA'si acik degilse).
    // Kod SILINMEDI -> tekrar acmak icin config'te "Identity:MfaEnabled": true yeter.
    // (Kullanici karari 2026-07-18: "mfa ve recovery kaldiralim, ilerde baska seyler yapariz".)
    // Varsayilan false; E2E gerekince Identity__MfaEnabled=true env'i ile MFA yolunu test eder.
    public bool MfaEnabled { get; init; }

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
