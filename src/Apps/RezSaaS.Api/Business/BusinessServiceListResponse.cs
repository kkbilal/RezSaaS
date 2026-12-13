namespace RezSaaS.Api.Business;

// ADDITIVE liste zarfi: mevcut oge listesi (Services) korunur, sonuna offset-pagination
// meta alanlari (TotalCount, Page, PageSize) eklenir.
public sealed record BusinessServiceListResponse(
    IReadOnlyCollection<BusinessServiceResponse> Services,
    int TotalCount,
    int Page,
    int PageSize);
