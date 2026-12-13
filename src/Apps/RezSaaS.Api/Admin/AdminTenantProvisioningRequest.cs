namespace RezSaaS.Api.Admin;

public sealed record AdminTenantProvisioningRequest(
    string Slug,
    string DisplayName,
    // Owner TAM OLARAK BIR yolla belirtilir: OwnerEmail (concierge onboarding; Identity'de
    // aktif hesapla birebir eslesir) VEYA OwnerUserAccountId (script/E2E yolu). Ikisi birden
    // ya da hicbiri -> 400 ADMIN_TENANT_PROVISIONING_INVALID.
    Guid? OwnerUserAccountId,
    // Salonun public kimligi (Business) ARTIK bu uc tarafindan olusturuluyor.
    // Kategori zorunlu: Business.Create bunu invariant olarak sart kosuyor ve public
    // kesif (/kesfet) kategoriye gore filtreliyor.
    // Onceden Business HIC olusturulmuyordu -> owner sube bile acamiyordu (BUSINESS_NOT_FOUND)
    // ve salon /kesfet'te hic gorunmuyordu. Bkz. BusinessProvisioningService.
    string CategoryKey,
    string? OwnerEmail = null);
