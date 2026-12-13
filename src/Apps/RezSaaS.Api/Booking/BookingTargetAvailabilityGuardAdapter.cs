using RezSaaS.BuildingBlocks.Booking;
using RezSaaS.BuildingBlocks.Tenancy;
using RezSaaS.Modules.Availability.Application;
using RezSaaS.Modules.Catalog.Application;
using RezSaaS.Modules.Organization.Application;
using RezSaaS.Modules.Resources.Application;

namespace RezSaaS.Api.Booking;

/// <summary>
/// Composition-root adapter: Booking'in <see cref="IBookingTargetAvailabilityGuard"/>
/// sozlesmesini Organization / Resources / Availability uygulama servisleriyle (salt-okunur)
/// besler. Onay aninda personel/kaynak/blok/izin yeniden kontrolu icin kullanilir (BIZ-09).
/// </summary>
/// <remarks>
/// FAIL-CLOSED: istekteki tenant context, sorulan tenant ile eslesmiyorsa <c>false</c> doner;
/// modul servisleri tenant query filter ile calistigi icin baska tenant verisi okunamaz.
/// </remarks>
public sealed class BookingTargetAvailabilityGuardAdapter : IBookingTargetAvailabilityGuard
{
    private readonly ITenantContextAccessor tenantContextAccessor;
    private readonly BookingTargetValidator validator;

    public BookingTargetAvailabilityGuardAdapter(
        StaffManagementService staffManagementService,
        StaffSkillService staffSkillService,
        ResourceManagementService resourceManagementService,
        PublicResourceAvailabilityQueryService resourceAvailabilityQueryService,
        AvailabilityQueryService availabilityQueryService,
        PublicCatalogSchedulingService catalogSchedulingService,
        BusinessEntityLabelQueryService labelQueryService,
        ITenantContextAccessor tenantContextAccessor)
    {
        this.tenantContextAccessor = tenantContextAccessor;
        validator = new BookingTargetValidator(
            staffManagementService,
            staffSkillService,
            resourceManagementService,
            resourceAvailabilityQueryService,
            availabilityQueryService,
            catalogSchedulingService,
            labelQueryService);
    }

    public async Task<bool> IsTargetAvailableAsync(
        Guid tenantId,
        Guid branchId,
        Guid staffMemberId,
        Guid resourceId,
        DateTimeOffset startUtc,
        DateTimeOffset endUtc,
        CancellationToken cancellationToken = default)
    {
        if (tenantContextAccessor.TenantId != tenantId)
        {
            return false;
        }

        return await validator.IsApprovalTargetAvailableAsync(
            branchId,
            staffMemberId,
            resourceId,
            startUtc,
            endUtc,
            cancellationToken);
    }
}
