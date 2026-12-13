using RezSaaS.BuildingBlocks.Paging;

namespace RezSaaS.Api.Business;

public sealed record BusinessAppointmentRequestListResult(
    BusinessAppointmentRequestOutcome Outcome,
    IReadOnlyCollection<BusinessAppointmentRequestResponse> Requests,
    string? ErrorCode,
    int TotalCount,
    int Page,
    int PageSize)
{
    // Sayfalanmamis liste (/pending, GetById) -> pagination alanlari kumeyi aynen yansitir.
    public static BusinessAppointmentRequestListResult Success(
        IReadOnlyCollection<BusinessAppointmentRequestResponse> requests)
    {
        return new BusinessAppointmentRequestListResult(
            BusinessAppointmentRequestOutcome.Success,
            requests,
            ErrorCode: null,
            TotalCount: requests.Count,
            Page: 1,
            PageSize: requests.Count == 0 ? 1 : requests.Count);
    }

    // Offset sayfalanmis liste (/ list).
    public static BusinessAppointmentRequestListResult SuccessPaged(
        IReadOnlyCollection<BusinessAppointmentRequestResponse> requests,
        int totalCount,
        int page,
        int pageSize)
    {
        return new BusinessAppointmentRequestListResult(
            BusinessAppointmentRequestOutcome.Success,
            requests,
            ErrorCode: null,
            totalCount,
            page,
            pageSize);
    }

    public static BusinessAppointmentRequestListResult Failure(
        BusinessAppointmentRequestOutcome outcome,
        string errorCode)
    {
        return new BusinessAppointmentRequestListResult(
            outcome,
            [],
            errorCode,
            TotalCount: 0,
            Page: 1,
            PageSize: PageRequest.DefaultPageSize);
    }
}
