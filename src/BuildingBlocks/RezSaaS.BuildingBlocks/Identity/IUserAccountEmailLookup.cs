namespace RezSaaS.BuildingBlocks.Identity;

/// <summary>
/// Cross-module contract implemented by the Identity module.
/// Resolves an active platform user account by exact (normalized, case-insensitive) e-mail
/// match for concierge onboarding. Never returns the raw e-mail address; callers receive only
/// the account id and a masked e-mail.
/// </summary>
public interface IUserAccountEmailLookup
{
    /// <summary>
    /// Returns the active account whose normalized e-mail equals the normalized input,
    /// or null when no active account matches (unknown, suspended or closed).
    /// </summary>
    Task<UserAccountEmailLookupResult?> FindActiveByEmailAsync(
        string email,
        CancellationToken cancellationToken = default);
}

public sealed record UserAccountEmailLookupResult(
    Guid UserAccountId,
    string MaskedEmail);
