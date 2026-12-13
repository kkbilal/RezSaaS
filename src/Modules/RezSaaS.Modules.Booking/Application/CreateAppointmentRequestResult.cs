namespace RezSaaS.Modules.Booking.Application;

public sealed record CreateAppointmentRequestResult(
    bool Succeeded,
    Guid? AppointmentRequestId,
    DateTimeOffset? ExpiresAtUtc,
    string? Status,
    bool IsReplay,
    string? ErrorCode)
{
    public static CreateAppointmentRequestResult Success(
        Guid appointmentRequestId,
        DateTimeOffset expiresAtUtc,
        string status = "PendingApproval",
        bool isReplay = false)
    {
        return new CreateAppointmentRequestResult(
            true,
            appointmentRequestId,
            expiresAtUtc,
            status,
            isReplay,
            ErrorCode: null);
    }

    /// <summary>Limit hatalarinda asilan ust sinir (or. 3 bekleyen talep, 20 gunluk talep).</summary>
    public int? Limit { get; init; }

    /// <summary>Limit hatalarinda kullanicinin mevcut sayimi (tum tenant'lar genelinde).</summary>
    public int? CurrentCount { get; init; }

    /// <summary>Kayan pencere limitlerinde pencere uzunlugu (saat); bekleyen limitte null.</summary>
    public int? WindowHours { get; init; }

    public static CreateAppointmentRequestResult LimitFailure(
        string errorCode,
        int limit,
        int currentCount,
        int? windowHours)
    {
        return Failure(errorCode) with
        {
            Limit = limit,
            CurrentCount = currentCount,
            WindowHours = windowHours,
        };
    }

    public static CreateAppointmentRequestResult Failure(string errorCode)
    {
        return new CreateAppointmentRequestResult(
            false,
            AppointmentRequestId: null,
            ExpiresAtUtc: null,
            Status: null,
            IsReplay: false,
            errorCode);
    }
}
