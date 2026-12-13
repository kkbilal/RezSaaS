namespace RezSaaS.Api.Business;

public sealed record BusinessAppointmentListResult(
    BusinessAppointmentOutcome Outcome,
    IReadOnlyCollection<BusinessAppointmentResponse> Appointments,
    string? ErrorCode,
    // Pagination alanlari OPSIYONEL (default) -> get-by-id ve failure factory'leri
    // degismeden calisir; yalniz sayfali randevu listesi SuccessPaged ile doldurur.
    int TotalCount = 0,
    int Page = 1,
    int PageSize = 20)
{
    public static BusinessAppointmentListResult Success(
        IReadOnlyCollection<BusinessAppointmentResponse> appointments)
    {
        return new BusinessAppointmentListResult(
            BusinessAppointmentOutcome.Success,
            appointments,
            ErrorCode: null);
    }

    public static BusinessAppointmentListResult SuccessPaged(
        IReadOnlyCollection<BusinessAppointmentResponse> appointments,
        int totalCount,
        int page,
        int pageSize)
    {
        return new BusinessAppointmentListResult(
            BusinessAppointmentOutcome.Success,
            appointments,
            ErrorCode: null,
            totalCount,
            page,
            pageSize);
    }

    public static BusinessAppointmentListResult Failure(
        BusinessAppointmentOutcome outcome,
        string errorCode)
    {
        return new BusinessAppointmentListResult(outcome, [], errorCode);
    }
}
