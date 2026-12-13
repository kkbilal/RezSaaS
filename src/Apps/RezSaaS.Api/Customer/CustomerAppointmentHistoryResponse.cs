namespace RezSaaS.Api.Customer;

public sealed record CustomerAppointmentHistoryResponse(
    IReadOnlyCollection<CustomerAppointmentHistoryItemResponse> Items,
    int TotalCount,
    int Page,
    int PageSize);
