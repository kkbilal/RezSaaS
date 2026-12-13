namespace RezSaaS.BuildingBlocks.Catalog;

/// <summary>
/// Catalog modulu tarafindan uygulanan, salt-okunur modul-arasi sozlesme.
/// Resources modulu bir kaynak turunu silmeden ONCE, aktif bir hizmetin varyantinin bu turu
/// zorunlu kaynak olarak isteyip istemedigini bunun uzerinden sorar.
/// </summary>
/// <remarks>
/// NEDEN: Varyantin istedigi tur silinirse slot motoru o hizmet icin sessizce 0 slot dondurur
/// (200 OK). Resources modulu Catalog'a dogrudan referans veremez; sozlesme BuildingBlocks'ta,
/// uygulamasi Catalog modulunde kayitlidir. Yalnizca var/yok bilgisi tasir.
/// </remarks>
public interface IResourceTypeUsageLookup
{
    /// <summary>
    /// Verilen tenant icinde arsivlenmemis bir hizmetin varyanti bu kaynak turunu istiyor mu?
    /// </summary>
    Task<bool> IsRequiredByActiveServiceVariantsAsync(
        Guid tenantId,
        Guid resourceTypeId,
        CancellationToken cancellationToken = default);
}
