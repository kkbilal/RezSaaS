namespace RezSaaS.Modules.Organization.Application;

/// <summary>
/// Public slug'dan cozumlenen minimum isletme kimligi (tenant + business id).
/// </summary>
public sealed record PublicBusinessTenantReference(
    Guid TenantId,
    Guid BusinessId);
