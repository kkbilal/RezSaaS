namespace RezSaaS.Api.Business;

public sealed record BusinessAppointmentRequestCustomerResponse(
    Guid UserAccountId,
    string MaskedEmail,
    string MaskedPhone)
{
    // Panelde gosterilecek musteri etiketi: maskeli e-posta, yoksa maskeli telefon, yoksa genel
    // etiket. Ham kimlik (GUID) veya ham PII asla etiket olarak donmez.
    public string DisplayName =>
        !string.IsNullOrWhiteSpace(MaskedEmail) ? MaskedEmail
        : !string.IsNullOrWhiteSpace(MaskedPhone) ? MaskedPhone
        : "Müşteri";
}
