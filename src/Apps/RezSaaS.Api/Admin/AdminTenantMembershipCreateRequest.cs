namespace RezSaaS.Api.Admin;

public sealed record AdminTenantMembershipCreateRequest(
    // Kullanici TAM OLARAK BIR yolla belirtilir: UserEmail (Identity'de aktif hesapla birebir
    // eslesir) VEYA UserAccountId. Ikisi birden ya da hicbiri -> 400.
    Guid? UserAccountId,
    string Role,
    Guid? BranchId,
    string? UserEmail = null);
