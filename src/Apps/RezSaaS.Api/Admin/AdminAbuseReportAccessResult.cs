namespace RezSaaS.Api.Admin;

public sealed record AdminAbuseReportAccessResult(
    AdminAbuseOutcome Outcome,
    IReadOnlyCollection<AdminBusinessAbuseReportResponse> Reports,
    AdminBusinessAbuseReportResponse? Report,
    AdminUserStrikeResponse? Strike,
    string? ErrorCode,
    // Pagination alanlari OPSIYONEL (default) -> liste disi factory'ler (review, strike,
    // failure) degismeden calisir; yalniz sayfali rapor listesi SuccessPaged ile doldurur.
    int TotalCount = 0,
    int Page = 1,
    int PageSize = 20)
{
    public static AdminAbuseReportAccessResult Success(
        IReadOnlyCollection<AdminBusinessAbuseReportResponse> reports)
    {
        return new AdminAbuseReportAccessResult(
            AdminAbuseOutcome.Success,
            reports,
            Report: null,
            Strike: null,
            ErrorCode: null);
    }

    public static AdminAbuseReportAccessResult SuccessPaged(
        IReadOnlyCollection<AdminBusinessAbuseReportResponse> reports,
        int totalCount,
        int page,
        int pageSize)
    {
        return new AdminAbuseReportAccessResult(
            AdminAbuseOutcome.Success,
            reports,
            Report: null,
            Strike: null,
            ErrorCode: null,
            totalCount,
            page,
            pageSize);
    }

    public static AdminAbuseReportAccessResult Success(
        AdminBusinessAbuseReportResponse report,
        AdminUserStrikeResponse? strike)
    {
        return new AdminAbuseReportAccessResult(
            AdminAbuseOutcome.Success,
            Reports: [],
            report,
            strike,
            ErrorCode: null);
    }

    public static AdminAbuseReportAccessResult Success(AdminUserStrikeResponse strike)
    {
        return new AdminAbuseReportAccessResult(
            AdminAbuseOutcome.Success,
            Reports: [],
            Report: null,
            strike,
            ErrorCode: null);
    }

    public static AdminAbuseReportAccessResult Failure(
        AdminAbuseOutcome outcome,
        string errorCode)
    {
        return new AdminAbuseReportAccessResult(
            outcome,
            Reports: [],
            Report: null,
            Strike: null,
            errorCode);
    }
}
