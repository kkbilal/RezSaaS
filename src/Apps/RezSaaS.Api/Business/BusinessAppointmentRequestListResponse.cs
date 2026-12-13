namespace RezSaaS.Api.Business;

public sealed record BusinessAppointmentRequestListResponse(
    IReadOnlyCollection<BusinessAppointmentRequestResponse> Requests,
    int TotalCount,
    int Page,
    int PageSize)
{
    // Daha fazla sayfa var mi (frontend "sonraki" butonu icin).
    public bool HasMore => (long)Page * PageSize < TotalCount;
}
