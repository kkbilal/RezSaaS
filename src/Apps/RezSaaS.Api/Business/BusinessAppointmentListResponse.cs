namespace RezSaaS.Api.Business;

public sealed record BusinessAppointmentListResponse(
    IReadOnlyCollection<BusinessAppointmentResponse> Appointments,
    int TotalCount,
    int Page,
    int PageSize);
