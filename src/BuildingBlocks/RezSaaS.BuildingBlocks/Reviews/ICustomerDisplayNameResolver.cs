namespace RezSaaS.BuildingBlocks.Reviews;

/// <summary>
/// Cross-module contract implemented by the Identity module.
/// Used by the Reviews module to resolve a masked customer display name
/// for public review display (PII hygiene).
/// </summary>
public interface ICustomerDisplayNameResolver
{
    /// <summary>
    /// Returns a display-safe customer name for the given user account id.
    /// Returns null if the user does not exist.
    /// </summary>
    Task<string?> ResolveAsync(
        Guid userAccountId,
        CancellationToken cancellationToken = default);

    /// <summary>
    /// Toplu cozumleme: bir sayfadaki TUM musterileri TEK sorguda (IN) coz.
    /// N+1'i (musteri basi ayri sorgu) engeller. Bulunmayan id sonuc sozlugunde YER ALMAZ.
    /// </summary>
    Task<IReadOnlyDictionary<Guid, string>> ResolveManyAsync(
        IReadOnlyCollection<Guid> userAccountIds,
        CancellationToken cancellationToken = default);
}