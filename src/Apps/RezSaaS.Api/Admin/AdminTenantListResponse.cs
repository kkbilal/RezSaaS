namespace RezSaaS.Api.Admin;

public sealed record AdminTenantListResponse(
    IReadOnlyCollection<AdminTenantListItemResponse> Tenants,
    int TotalCount,
    int Page,
    int PageSize);
