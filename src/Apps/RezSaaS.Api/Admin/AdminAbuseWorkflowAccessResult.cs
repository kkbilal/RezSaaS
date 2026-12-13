namespace RezSaaS.Api.Admin;

public sealed record AdminAbuseWorkflowAccessResult(
    AdminAbuseOutcome Outcome,
    IReadOnlyCollection<AdminAbuseAppealResponse> Appeals,
    IReadOnlyCollection<AdminAccountClosureCaseResponse> ClosureCases,
    AdminAbuseAppealResponse? Appeal,
    AdminAccountClosureCaseResponse? ClosureCase,
    string? ErrorCode,
    // Pagination alanlari OPSIYONEL (default) -> tekil/failure factory'leri degismeden calisir;
    // yalniz sayfali appeal / closure-case listeleri SuccessPaged ile doldurur.
    int TotalCount = 0,
    int Page = 1,
    int PageSize = 20)
{
    public static AdminAbuseWorkflowAccessResult Success(
        IReadOnlyCollection<AdminAbuseAppealResponse> appeals)
    {
        return new AdminAbuseWorkflowAccessResult(
            AdminAbuseOutcome.Success,
            appeals,
            ClosureCases: [],
            Appeal: null,
            ClosureCase: null,
            ErrorCode: null);
    }

    public static AdminAbuseWorkflowAccessResult SuccessPaged(
        IReadOnlyCollection<AdminAbuseAppealResponse> appeals,
        int totalCount,
        int page,
        int pageSize)
    {
        return new AdminAbuseWorkflowAccessResult(
            AdminAbuseOutcome.Success,
            appeals,
            ClosureCases: [],
            Appeal: null,
            ClosureCase: null,
            ErrorCode: null,
            totalCount,
            page,
            pageSize);
    }

    public static AdminAbuseWorkflowAccessResult Success(
        IReadOnlyCollection<AdminAccountClosureCaseResponse> closureCases)
    {
        return new AdminAbuseWorkflowAccessResult(
            AdminAbuseOutcome.Success,
            Appeals: [],
            closureCases,
            Appeal: null,
            ClosureCase: null,
            ErrorCode: null);
    }

    public static AdminAbuseWorkflowAccessResult SuccessPaged(
        IReadOnlyCollection<AdminAccountClosureCaseResponse> closureCases,
        int totalCount,
        int page,
        int pageSize)
    {
        return new AdminAbuseWorkflowAccessResult(
            AdminAbuseOutcome.Success,
            Appeals: [],
            closureCases,
            Appeal: null,
            ClosureCase: null,
            ErrorCode: null,
            totalCount,
            page,
            pageSize);
    }

    public static AdminAbuseWorkflowAccessResult Success(AdminAbuseAppealResponse appeal)
    {
        return new AdminAbuseWorkflowAccessResult(
            AdminAbuseOutcome.Success,
            Appeals: [],
            ClosureCases: [],
            appeal,
            ClosureCase: null,
            ErrorCode: null);
    }

    public static AdminAbuseWorkflowAccessResult Success(AdminAccountClosureCaseResponse closureCase)
    {
        return new AdminAbuseWorkflowAccessResult(
            AdminAbuseOutcome.Success,
            Appeals: [],
            ClosureCases: [],
            Appeal: null,
            closureCase,
            ErrorCode: null);
    }

    public static AdminAbuseWorkflowAccessResult Created(AdminAccountClosureCaseResponse closureCase)
    {
        return new AdminAbuseWorkflowAccessResult(
            AdminAbuseOutcome.Created,
            Appeals: [],
            ClosureCases: [],
            Appeal: null,
            closureCase,
            ErrorCode: null);
    }

    public static AdminAbuseWorkflowAccessResult Failure(
        AdminAbuseOutcome outcome,
        string errorCode)
    {
        return new AdminAbuseWorkflowAccessResult(
            outcome,
            Appeals: [],
            ClosureCases: [],
            Appeal: null,
            ClosureCase: null,
            errorCode);
    }
}
