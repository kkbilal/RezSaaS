namespace RezSaaS.Api.Admin;

public sealed record AdminAbuseAppealListResponse(
    IReadOnlyCollection<AdminAbuseAppealResponse> Appeals,
    int TotalCount,
    int Page,
    int PageSize);
