namespace RezSaaS.Modules.Catalog.Application;

public sealed record ServiceManagementResult(
    bool Succeeded,
    string? ErrorCode,
    ServiceView? Service,
    IReadOnlyCollection<ServiceView>? Services,
    // Pagination alanlari OPSIYONEL (default) -> liste disi factory'ler (Success, Failure)
    // degismeden derlenir; yalniz sayfali liste SuccessPaged ile doldurur.
    int TotalCount = 0,
    int Page = 1,
    int PageSize = 20)
{
    public static ServiceManagementResult Success(ServiceView service)
        => new(true, null, service, null);

    public static ServiceManagementResult SuccessList(IReadOnlyCollection<ServiceView> services)
        => new(true, null, null, services);

    public static ServiceManagementResult SuccessPaged(
        IReadOnlyCollection<ServiceView> services,
        int totalCount,
        int page,
        int pageSize)
        => new(true, null, null, services, totalCount, page, pageSize);

    public static ServiceManagementResult Failure(string errorCode)
        => new(false, errorCode, null, null);
}
