using RezSaaS.Api.PublicApi;
using RezSaaS.Modules.Availability.Application;
using RezSaaS.Modules.Catalog.Application;
using RezSaaS.Modules.Organization.Application;
using RezSaaS.Modules.Resources.Application;

namespace RezSaaS.Api.Booking;

/// <summary>
/// Composition-root yardimcisi: bir randevu hedefinin (personel + kaynak + zaman araligi)
/// planlanabilir olup olmadigini Organization / Resources / Availability / Catalog
/// modullerinin mevcut uygulama servisleri uzerinden (salt-okunur) dogrular.
/// </summary>
/// <remarks>
/// Booking modulu diger modullere referans veremez; bu kontroller bu yuzden API katmaninda
/// birlestirilir. Tum servisler tenant query filter'i ile calisir: cagiran taraf tenant
/// context'i set etmis olmalidir (business endpoint'leri header'dan set eder). Baska
/// tenant'a ait personel/kaynak bu yuzden "bulunamadi" olarak gorunur.
///
/// DI'ye kayitli degildir; <see cref="Business.BusinessAppointmentComposer"/> ve
/// <see cref="BookingTargetAvailabilityGuardAdapter"/> modul servisleriyle olusturur.
/// </remarks>
public sealed class BookingTargetValidator
{
    public const string OutsideWorkingHours = "APPOINTMENT_REBOOK_OUTSIDE_WORKING_HOURS";
    public const string ResourceInvalid = "APPOINTMENT_REBOOK_RESOURCE_INVALID";
    public const string ResourceTypeMismatch = "APPOINTMENT_REBOOK_RESOURCE_TYPE_MISMATCH";
    public const string ResourceUnavailable = "APPOINTMENT_REBOOK_RESOURCE_UNAVAILABLE";
    public const string StaffInactive = "APPOINTMENT_REBOOK_STAFF_INACTIVE";
    public const string StaffInvalid = "APPOINTMENT_REBOOK_STAFF_INVALID";
    public const string StaffSkillMissing = "APPOINTMENT_REBOOK_STAFF_SKILL_MISSING";
    public const string StaffUnavailable = "APPOINTMENT_REBOOK_STAFF_UNAVAILABLE";

    private const string ActiveStatus = "Active";

    private readonly AvailabilityQueryService availabilityQueryService;
    private readonly PublicCatalogSchedulingService catalogSchedulingService;
    private readonly BusinessEntityLabelQueryService labelQueryService;
    private readonly PublicResourceAvailabilityQueryService resourceAvailabilityQueryService;
    private readonly ResourceManagementService resourceManagementService;
    private readonly StaffManagementService staffManagementService;
    private readonly StaffSkillService staffSkillService;

    public BookingTargetValidator(
        StaffManagementService staffManagementService,
        StaffSkillService staffSkillService,
        ResourceManagementService resourceManagementService,
        PublicResourceAvailabilityQueryService resourceAvailabilityQueryService,
        AvailabilityQueryService availabilityQueryService,
        PublicCatalogSchedulingService catalogSchedulingService,
        BusinessEntityLabelQueryService labelQueryService)
    {
        this.staffManagementService = staffManagementService;
        this.staffSkillService = staffSkillService;
        this.resourceManagementService = resourceManagementService;
        this.resourceAvailabilityQueryService = resourceAvailabilityQueryService;
        this.availabilityQueryService = availabilityQueryService;
        this.catalogSchedulingService = catalogSchedulingService;
        this.labelQueryService = labelQueryService;
    }

    /// <summary>
    /// Rebook hedefini tam dogrular: personel/kaynak var, subeye ait ve aktif; personel
    /// gerekli yetkinliklere sahip; kaynak gerekli kaynak turunde; aralik sube calisma saatleri
    /// icinde; personel musaitsizligi ve kaynak bloku ile cakismiyor. Gecerliyse <c>null</c>,
    /// degilse hata kodu doner. Onayli randevu cakismasi Booking servisinde (DB) kontrol edilir.
    /// </summary>
    public async Task<string?> ValidateRebookTargetAsync(
        Guid branchId,
        Guid staffMemberId,
        Guid resourceId,
        IReadOnlyCollection<Guid> serviceVariantIds,
        DateTimeOffset startUtc,
        DateTimeOffset endUtc,
        CancellationToken cancellationToken = default)
    {
        StaffManagementResult staffResult =
            await staffManagementService.GetByIdAsync(staffMemberId, cancellationToken);

        if (!staffResult.Succeeded
            || staffResult.Staff is null
            || staffResult.Staff.BranchId != branchId)
        {
            return StaffInvalid;
        }

        if (!string.Equals(staffResult.Staff.Status, ActiveStatus, StringComparison.Ordinal))
        {
            return StaffInactive;
        }

        ResourceView? resource = await FindBranchResourceAsync(
            branchId,
            resourceId,
            cancellationToken);

        if (resource is null)
        {
            return ResourceInvalid;
        }

        if (!string.Equals(resource.Status, ActiveStatus, StringComparison.Ordinal))
        {
            return ResourceUnavailable;
        }

        // Snapshot satirindaki varyant artik aktif bir hizmete ait olmayabilir (hizmet
        // arsivlenmis). O durumda o satir icin yetkinlik/kaynak turu kurali uygulanamaz;
        // randevu zaten snapshot ile tasinir.
        IReadOnlyCollection<PublicServiceVariantSchedulingView> variants =
            await catalogSchedulingService.GetVariantsAsync(
                serviceVariantIds,
                cancellationToken);
        Guid[] requiredSkillIds = variants
            .SelectMany(entity => entity.RequiredSkillIds)
            .Distinct()
            .ToArray();

        if (requiredSkillIds.Length > 0)
        {
            HashSet<Guid> staffSkillIds =
                [.. await staffSkillService.GetSkillIdsForStaffAsync(staffMemberId, cancellationToken)];

            if (!requiredSkillIds.All(staffSkillIds.Contains))
            {
                return StaffSkillMissing;
            }
        }

        Guid[] requiredResourceTypeIds = variants
            .Select(entity => entity.RequiredResourceTypeId)
            .OfType<Guid>()
            .Distinct()
            .ToArray();

        if (requiredResourceTypeIds.Length == 1
            && resource.ResourceTypeId != requiredResourceTypeIds[0])
        {
            return ResourceTypeMismatch;
        }

        if (!await IsWithinWorkingHoursAsync(branchId, startUtc, endUtc, cancellationToken))
        {
            return OutsideWorkingHours;
        }

        if (await HasStaffUnavailabilityAsync(branchId, staffMemberId, startUtc, endUtc, cancellationToken))
        {
            return StaffUnavailable;
        }

        if (await HasResourceBlockAsync(resourceId, startUtc, endUtc, cancellationToken))
        {
            return ResourceUnavailable;
        }

        return null;
    }

    /// <summary>
    /// Onay aninda yeniden kontrol (BIZ-09): personel aktif + subede, kaynak hizmette + subede,
    /// araliga cakisan kaynak bloku veya personel musaitsizligi yok. Calisma saati ve
    /// yetkinlik talep olusturulurken dogrulandigi icin burada tekrar zorlanmaz.
    /// </summary>
    public async Task<bool> IsApprovalTargetAvailableAsync(
        Guid branchId,
        Guid staffMemberId,
        Guid resourceId,
        DateTimeOffset startUtc,
        DateTimeOffset endUtc,
        CancellationToken cancellationToken = default)
    {
        StaffManagementResult staffResult =
            await staffManagementService.GetByIdAsync(staffMemberId, cancellationToken);

        if (!staffResult.Succeeded
            || staffResult.Staff is null
            || staffResult.Staff.BranchId != branchId
            || !string.Equals(staffResult.Staff.Status, ActiveStatus, StringComparison.Ordinal))
        {
            return false;
        }

        ResourceView? resource = await FindBranchResourceAsync(
            branchId,
            resourceId,
            cancellationToken);

        if (resource is null
            || !string.Equals(resource.Status, ActiveStatus, StringComparison.Ordinal))
        {
            return false;
        }

        return !await HasStaffUnavailabilityAsync(branchId, staffMemberId, startUtc, endUtc, cancellationToken)
            && !await HasResourceBlockAsync(resourceId, startUtc, endUtc, cancellationToken);
    }

    private async Task<ResourceView?> FindBranchResourceAsync(
        Guid branchId,
        Guid resourceId,
        CancellationToken cancellationToken)
    {
        ResourceManagementResult resourceResult =
            await resourceManagementService.ListByBranchAsync(branchId, cancellationToken);

        return resourceResult.Succeeded
            ? resourceResult.Resources?.SingleOrDefault(entity => entity.Id == resourceId)
            : null;
    }

    private async Task<bool> IsWithinWorkingHoursAsync(
        Guid branchId,
        DateTimeOffset startUtc,
        DateTimeOffset endUtc,
        CancellationToken cancellationToken)
    {
        IReadOnlyDictionary<Guid, BranchLabelView> branches =
            await labelQueryService.GetBranchLabelsAsync([branchId], cancellationToken);

        // FAIL-CLOSED: sube veya saat dilimi cozulemiyorsa calisma saati dogrulanamaz.
        if (!branches.TryGetValue(branchId, out BranchLabelView? branch)
            || !PublicTimeZoneResolver.TryFind(branch.TimeZoneId, out TimeZoneInfo? timeZoneInfo))
        {
            return false;
        }

        DateTime localStart = PublicTimeZoneResolver.ConvertUtcToLocal(startUtc, timeZoneInfo!);
        DateTime localEnd = PublicTimeZoneResolver.ConvertUtcToLocal(endUtc, timeZoneInfo!);
        DateOnly localDate = DateOnly.FromDateTime(localStart);

        if (DateOnly.FromDateTime(localEnd) != localDate)
        {
            return false;
        }

        IReadOnlyCollection<BranchWorkingHoursView> workingHours =
            await availabilityQueryService.GetBranchWorkingHoursAsync(branchId, cancellationToken);
        BranchWorkingHoursView? day = workingHours
            .SingleOrDefault(entity => entity.DayOfWeek == localDate.DayOfWeek);

        if (day is null || day.IsClosed)
        {
            return false;
        }

        DateTime opensAtLocal = localDate.ToDateTime(day.OpensAt, DateTimeKind.Unspecified);
        DateTime closesAtLocal = localDate.ToDateTime(day.ClosesAt, DateTimeKind.Unspecified);

        return localStart >= opensAtLocal && localEnd <= closesAtLocal;
    }

    private async Task<bool> HasStaffUnavailabilityAsync(
        Guid branchId,
        Guid staffMemberId,
        DateTimeOffset startUtc,
        DateTimeOffset endUtc,
        CancellationToken cancellationToken)
    {
        AvailabilitySnapshot? snapshot = await availabilityQueryService.GetBranchSnapshotAsync(
            branchId,
            startUtc,
            endUtc,
            [staffMemberId],
            cancellationToken);

        // FAIL-CLOSED: tenant context yoksa snapshot null doner.
        return snapshot is null
            || snapshot.StaffUnavailableTimes.Any(entity =>
                entity.StaffMemberId == staffMemberId
                && entity.StartUtc < endUtc
                && entity.EndUtc > startUtc);
    }

    private async Task<bool> HasResourceBlockAsync(
        Guid resourceId,
        DateTimeOffset startUtc,
        DateTimeOffset endUtc,
        CancellationToken cancellationToken)
    {
        IReadOnlyCollection<PublicResourceBlockView> blocks =
            await resourceAvailabilityQueryService.GetResourceBlocksAsync(
                [resourceId],
                startUtc,
                endUtc,
                cancellationToken);

        return blocks.Any(entity =>
            entity.ResourceId == resourceId
            && entity.StartUtc < endUtc
            && entity.EndUtc > startUtc);
    }
}
