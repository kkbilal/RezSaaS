namespace RezSaaS.Api.Business;

public sealed record BusinessServiceResult(
    BusinessServiceOutcome Outcome,
    string? ErrorCode,
    BusinessServiceResponse? Service,
    IReadOnlyCollection<BusinessServiceResponse>? Services,
    // Pagination alanlari OPSIYONEL (default) -> tekil/failure factory'ler degismeden derlenir;
    // yalniz sayfali liste SuccessPaged ile doldurur.
    int TotalCount = 0,
    int Page = 1,
    int PageSize = 20)
{
    public static BusinessServiceResult Success(BusinessServiceResponse service)
        => new(BusinessServiceOutcome.Success, null, service, null);
    public static BusinessServiceResult SuccessList(IReadOnlyCollection<BusinessServiceResponse> services)
        => new(BusinessServiceOutcome.Success, null, null, services);
    public static BusinessServiceResult SuccessPaged(
        IReadOnlyCollection<BusinessServiceResponse> services, int totalCount, int page, int pageSize)
        => new(BusinessServiceOutcome.Success, null, null, services, totalCount, page, pageSize);
    public static BusinessServiceResult Failure(BusinessServiceOutcome outcome, string errorCode)
        => new(outcome, errorCode, null, null);
}
