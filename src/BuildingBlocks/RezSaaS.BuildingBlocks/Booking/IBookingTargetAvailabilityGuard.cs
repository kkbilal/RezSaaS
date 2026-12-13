namespace RezSaaS.BuildingBlocks.Booking;

/// <summary>
/// Booking modulunun onay (approve) aninda kullandigi salt-okunur modul-arasi sozlesme:
/// talepteki personel ve kaynak, istenen zaman araliginda HALA planlanabilir mi?
/// </summary>
/// <remarks>
/// NEDEN BOYLE: <c>PendingApproval</c> slot bloklamaz ve talep olusturulduktan sonra personel
/// arsivlenebilir, kaynak hizmet disi birakilabilir, kaynak bloku veya personel izni
/// eklenebilir. Onay bu sinyalleri yeniden kontrol etmezse arsivlenmis personele / bloklu
/// kaynaga kesinlesmis randevu yazilir (BIZ-09).
///
/// Booking modulu Organization / Resources / Availability modullerine DOGRUDAN referans
/// veremez (ModuleDependencyTests). Sozlesme burada, uygulamasi composition root'ta
/// (<c>RezSaaS.Api.Booking</c>) baglanir -- <see cref="IStaffAppointmentGuard"/> ile ayni kalip.
///
/// Yalnizca evet/hayir bilgisi tasir; is kurali veya entity sizmaz. Uygulama fail-closed
/// olmalidir: tenant context eslesmiyorsa veya kayit bulunamiyorsa <c>false</c> doner.
/// Onaydaki DB seviyesindeki onayli-cakisma kontrolu ve <c>Superseded</c> davranisi bu
/// sozlesmeden bagimsiz olarak calismaya devam eder.
/// </remarks>
public interface IBookingTargetAvailabilityGuard
{
    /// <summary>
    /// Personel aktif ve subeye ait, kaynak hizmette ve subeye ait; araliga cakisan kaynak
    /// bloku veya personel musaitsizligi yok ise <c>true</c>.
    /// </summary>
    Task<bool> IsTargetAvailableAsync(
        Guid tenantId,
        Guid branchId,
        Guid staffMemberId,
        Guid resourceId,
        DateTimeOffset startUtc,
        DateTimeOffset endUtc,
        CancellationToken cancellationToken = default);
}
