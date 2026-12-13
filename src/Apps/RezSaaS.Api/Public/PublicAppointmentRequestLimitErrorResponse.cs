namespace RezSaaS.Api.PublicApi;

/// <summary>
/// Kullanici basina talep limiti asildiginda 429 govdesi.
/// <c>ErrorCode</c>: <c>BOOKING_PENDING_LIMIT_EXCEEDED</c> veya <c>BOOKING_DAILY_LIMIT_EXCEEDED</c>.
/// Sayimlar tum isletmeler genelindedir. <c>WindowHours</c> yalnizca gunluk (kayan 24 saat)
/// limitte doludur.
/// </summary>
public sealed record PublicAppointmentRequestLimitErrorResponse(
    string ErrorCode,
    int Limit,
    int CurrentCount,
    int? WindowHours);
