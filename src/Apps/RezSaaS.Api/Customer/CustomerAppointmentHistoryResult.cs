namespace RezSaaS.Api.Customer;

public sealed record CustomerAppointmentHistoryResult(
    CustomerAppointmentHistoryOutcome Outcome,
    IReadOnlyCollection<CustomerAppointmentHistoryItemResponse> Items,
    string? ErrorCode,
    // Bu result yalnizca appointment-history ucuna ait (DEDICATED). Pagination alanlari
    // yine de OPSIYONEL default -> Failure gibi liste-disi factory'ler degismeden derlenir.
    int TotalCount = 0,
    int Page = 1,
    int PageSize = 20)
{
    public static CustomerAppointmentHistoryResult SuccessPaged(
        IReadOnlyCollection<CustomerAppointmentHistoryItemResponse> items,
        int totalCount,
        int page,
        int pageSize)
    {
        return new CustomerAppointmentHistoryResult(
            CustomerAppointmentHistoryOutcome.Success,
            items,
            null,
            totalCount,
            page,
            pageSize);
    }

    public static CustomerAppointmentHistoryResult Failure(
        CustomerAppointmentHistoryOutcome outcome,
        string errorCode)
    {
        return new CustomerAppointmentHistoryResult(outcome, [], errorCode);
    }
}
