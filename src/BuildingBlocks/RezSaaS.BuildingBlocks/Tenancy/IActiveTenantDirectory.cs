namespace RezSaaS.BuildingBlocks.Tenancy;

/// <summary>
/// Tenant Management modulu tarafindan uygulanan, salt-okunur tenant durum sozlesmesi.
/// Diger moduller (ornegin Organization'in public discovery uclari) Suspended/Closed
/// tenant'lari gizlemek icin bunu kullanir; TenantManagement'a dogrudan referans vermez.
/// </summary>
public interface IActiveTenantDirectory
{
    /// <summary>
    /// Aktif tenant id'lerini (en eski once) en fazla <paramref name="maxCount"/> adet dondurur.
    /// </summary>
    Task<IReadOnlyCollection<Guid>> GetActiveTenantIdsAsync(
        int maxCount,
        CancellationToken cancellationToken = default);

    /// <summary>
    /// Verilen tenant id'lerinden yalnizca aktif olanlari dondurur.
    /// </summary>
    Task<IReadOnlyCollection<Guid>> FilterActiveTenantIdsAsync(
        IReadOnlyCollection<Guid> tenantIds,
        CancellationToken cancellationToken = default);

    /// <summary>
    /// Tenant aktif mi?
    /// </summary>
    Task<bool> IsActiveAsync(
        Guid tenantId,
        CancellationToken cancellationToken = default);
}
