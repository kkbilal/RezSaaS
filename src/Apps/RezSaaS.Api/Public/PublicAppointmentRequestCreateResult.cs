namespace RezSaaS.Api.PublicApi;

public sealed record PublicAppointmentRequestCreateResult(
    PublicAppointmentRequestCreateOutcome Outcome,
    PublicAppointmentRequestCreateResponse? Response,
    string? ErrorCode)
{
    public static PublicAppointmentRequestCreateResult Created(
        Guid appointmentRequestId,
        DateTimeOffset expiresAtUtc,
        string status)
    {
        return new PublicAppointmentRequestCreateResult(
            PublicAppointmentRequestCreateOutcome.Created,
            new PublicAppointmentRequestCreateResponse(
                appointmentRequestId,
                expiresAtUtc,
                status),
            ErrorCode: null);
    }

    public static PublicAppointmentRequestCreateResult Replayed(
        Guid appointmentRequestId,
        DateTimeOffset expiresAtUtc,
        string status)
    {
        return new PublicAppointmentRequestCreateResult(
            PublicAppointmentRequestCreateOutcome.Replayed,
            new PublicAppointmentRequestCreateResponse(
                appointmentRequestId,
                expiresAtUtc,
                status),
            ErrorCode: null);
    }

    /// <summary>Kullanici basina talep limiti asildiginda 429 govdesi.</summary>
    public PublicAppointmentRequestLimitErrorResponse? LimitError { get; init; }

    public static PublicAppointmentRequestCreateResult LimitExceeded(
        string errorCode,
        int? limit,
        int? currentCount,
        int? windowHours)
    {
        return Failure(PublicAppointmentRequestCreateOutcome.TooManyRequests, errorCode) with
        {
            LimitError = new PublicAppointmentRequestLimitErrorResponse(
                errorCode,
                limit ?? 0,
                currentCount ?? 0,
                windowHours),
        };
    }

    public static PublicAppointmentRequestCreateResult Failure(
        PublicAppointmentRequestCreateOutcome outcome,
        string errorCode)
    {
        return new PublicAppointmentRequestCreateResult(
            outcome,
            Response: null,
            errorCode);
    }
}
