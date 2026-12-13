using Microsoft.Extensions.Options;
using RezSaaS.BuildingBlocks.Tenancy;
using RezSaaS.Modules.Availability.Application;
using RezSaaS.Modules.Booking.Application;
using RezSaaS.Modules.Catalog.Application;
using RezSaaS.Modules.Organization.Application;
using RezSaaS.Modules.Resources.Application;
using RezSaaS.Modules.TenantManagement.Application;

namespace RezSaaS.Api.PublicApi;

public sealed class PublicSlotSearchComposer
{
    private readonly AvailabilityQueryService availabilityQueryService;
    private readonly PublicBusinessDirectoryService businessDirectoryService;
    private readonly ConfirmedAppointmentQueryService confirmedAppointmentQueryService;
    private readonly PublicCatalogSchedulingService catalogSchedulingService;
    private readonly IOptions<PublicSlotSearchOptions> options;
    private readonly IOptions<BookingSecurityOptions> bookingSecurityOptions;
    private readonly TimeProvider timeProvider;
    private readonly PublicResourceAvailabilityQueryService resourceAvailabilityQueryService;
    private readonly TenantLifecycleQueryService tenantLifecycleQueryService;
    private readonly ITenantContextAccessor tenantContextAccessor;

    public PublicSlotSearchComposer(
        PublicBusinessDirectoryService businessDirectoryService,
        PublicCatalogSchedulingService catalogSchedulingService,
        AvailabilityQueryService availabilityQueryService,
        PublicResourceAvailabilityQueryService resourceAvailabilityQueryService,
        ConfirmedAppointmentQueryService confirmedAppointmentQueryService,
        TenantLifecycleQueryService tenantLifecycleQueryService,
        ITenantContextAccessor tenantContextAccessor,
        IOptions<PublicSlotSearchOptions> options,
        IOptions<BookingSecurityOptions> bookingSecurityOptions,
        TimeProvider timeProvider)
    {
        this.bookingSecurityOptions = bookingSecurityOptions;
        this.timeProvider = timeProvider;
        this.businessDirectoryService = businessDirectoryService;
        this.catalogSchedulingService = catalogSchedulingService;
        this.availabilityQueryService = availabilityQueryService;
        this.resourceAvailabilityQueryService = resourceAvailabilityQueryService;
        this.confirmedAppointmentQueryService = confirmedAppointmentQueryService;
        this.tenantLifecycleQueryService = tenantLifecycleQueryService;
        this.tenantContextAccessor = tenantContextAccessor;
        this.options = options;
    }

    public async Task<PublicSlotSearchResponse?> SearchAsync(
        string businessSlug,
        PublicSlotSearchRequest request,
        CancellationToken cancellationToken = default)
    {
        PublicBusinessCompositionContext? business =
            await businessDirectoryService.GetCompositionContextBySlugAsync(
                businessSlug,
                cancellationToken);

        if (business is null
            || !await tenantLifecycleQueryService.IsActiveAsync(
                business.TenantId,
                cancellationToken))
        {
            return null;
        }

        PublicBusinessBranchContext? branch = business.Branches
            .SingleOrDefault(entity =>
                string.Equals(entity.Slug, request.BranchSlug, StringComparison.OrdinalIgnoreCase));

        if (branch is null)
        {
            return null;
        }

        Guid? previousTenantId = tenantContextAccessor.TenantId;
        tenantContextAccessor.TenantId = business.TenantId;

        try
        {
            Guid[] requestedVariantIds = request.ServiceVariantIds
                .Distinct()
                .ToArray();
            IReadOnlyCollection<PublicServiceVariantSchedulingView> variants =
                await catalogSchedulingService.GetVariantsAsync(
                    requestedVariantIds,
                    cancellationToken);

            if (variants.Count != requestedVariantIds.Length)
            {
                return null;
            }

            int durationMinutes = variants.Sum(entity => entity.DurationMinutes);
            PublicSlotSearchResponse emptyResponse = CreateResponse(
                business,
                branch,
                request,
                requestedVariantIds,
                durationMinutes,
                []);

            if (!PublicTimeZoneResolver.TryFind(branch.TimeZoneId, out TimeZoneInfo? timeZoneInfo))
            {
                return emptyResponse;
            }

            // Talep olusturma (CreateAppointmentRequestService) `start <= now + responseBuffer`
            // olan baslangiclari APPOINTMENT_REQUEST_TOO_SOON ile reddeder. Ayni sinir burada
            // uygulanir: gecmis/cok yakin slotlar listelenmez ve MaxPublicSlots kotasini tuketmez.
            DateTimeOffset nowUtc = timeProvider.GetUtcNow();
            DateTimeOffset earliestBookableStartUtc =
                nowUtc.Add(bookingSecurityOptions.Value.DefaultResponseBuffer);

            // Gecmis tarih: hicbir slot rezerve edilemez -> bos liste (sinir donusumlerine girmeden).
            if (request.Date < DateOnly.FromDateTime(nowUtc.UtcDateTime).AddDays(-1))
            {
                return emptyResponse;
            }

            Guid[] requiredResourceTypeIds = variants
                .Select(entity => entity.RequiredResourceTypeId)
                .OfType<Guid>()
                .Distinct()
                .ToArray();

            if (requiredResourceTypeIds.Length > 1)
            {
                return emptyResponse;
            }

            Guid? requiredResourceTypeId = requiredResourceTypeIds.Length == 0
                ? null
                : requiredResourceTypeIds[0];
            Guid[] requiredSkillIds = variants
                .SelectMany(entity => entity.RequiredSkillIds)
                .Distinct()
                .ToArray();
            PublicStaffMemberView[] staffCandidates = GetStaffCandidates(
                branch,
                request.StaffMemberId,
                requiredSkillIds);

            if (staffCandidates.Length == 0)
            {
                return emptyResponse;
            }

            IReadOnlyCollection<PublicResourceCandidateView> resourceCandidates =
                await resourceAvailabilityQueryService.GetActiveResourcesAsync(
                    branch.Id,
                    requiredResourceTypeId,
                    cancellationToken);

            if (resourceCandidates.Count == 0)
            {
                return emptyResponse;
            }

            TimeZoneInfo resolvedTimeZoneInfo = timeZoneInfo!;
            DateTimeOffset dayStartUtc = PublicTimeZoneResolver.ConvertLocalToUtcLenient(
                request.Date.ToDateTime(TimeOnly.MinValue, DateTimeKind.Unspecified),
                resolvedTimeZoneInfo);
            DateTimeOffset dayEndUtc = PublicTimeZoneResolver.ConvertLocalToUtcLenient(
                request.Date.AddDays(1).ToDateTime(TimeOnly.MinValue, DateTimeKind.Unspecified),
                resolvedTimeZoneInfo);
            AvailabilitySnapshot? availabilitySnapshot =
                await availabilityQueryService.GetBranchSnapshotAsync(
                    branch.Id,
                    dayStartUtc,
                    dayEndUtc,
                    staffCandidates.Select(entity => entity.Id).ToArray(),
                    cancellationToken);

            if (availabilitySnapshot is null)
            {
                return emptyResponse;
            }

            BranchWorkingHoursView? workingHours = availabilitySnapshot.WorkingHours
                .SingleOrDefault(entity => entity.DayOfWeek == request.Date.DayOfWeek);

            if (workingHours is null || workingHours.IsClosed)
            {
                return emptyResponse;
            }

            Guid[] resourceIds = resourceCandidates
                .Select(entity => entity.Id)
                .ToArray();
            IReadOnlyCollection<PublicResourceBlockView> resourceBlocks =
                await resourceAvailabilityQueryService.GetResourceBlocksAsync(
                    resourceIds,
                    dayStartUtc,
                    dayEndUtc,
                    cancellationToken);
            IReadOnlyCollection<ConfirmedAppointmentBusyTimeView> confirmedBusyTimes =
                await confirmedAppointmentQueryService.GetBusyTimesAsync(
                    branch.Id,
                    dayStartUtc,
                    dayEndUtc,
                    cancellationToken);
            List<PublicSlotResponse> slots = GenerateSlots(
                request.Date,
                workingHours,
                durationMinutes,
                resolvedTimeZoneInfo,
                staffCandidates,
                resourceCandidates,
                availabilitySnapshot.StaffUnavailableTimes,
                resourceBlocks,
                confirmedBusyTimes,
                earliestBookableStartUtc,
                branch.SlotIntervalMinutes ?? options.Value.SlotIntervalMinutes,
                branch.MaxPublicSlots ?? options.Value.MaxSlots,
                // FAIL-CLOSED: yalnizca ACIKCA "ShowNames" ise isim gonderilir. Taninmayan/bos
                // bir deger gelirse isim GIZLENIR -- gizlilikte varsayilan "gizle" olmali.
                // (PublicBusinessProfileComposer ile ayni kalip.)
                showStaffNames: string.Equals(
                    business.StaffDisplayPolicy,
                    "ShowNames",
                    StringComparison.OrdinalIgnoreCase));

            return CreateResponse(
                business,
                branch,
                request,
                requestedVariantIds,
                durationMinutes,
                slots);
        }
        finally
        {
            tenantContextAccessor.TenantId = previousTenantId;
        }
    }

    private static List<PublicSlotResponse> GenerateSlots(
        DateOnly date,
        BranchWorkingHoursView workingHours,
        int durationMinutes,
        TimeZoneInfo timeZoneInfo,
        IReadOnlyCollection<PublicStaffMemberView> staffCandidates,
        IReadOnlyCollection<PublicResourceCandidateView> resourceCandidates,
        IReadOnlyCollection<StaffUnavailableTimeView> staffUnavailableTimes,
        IReadOnlyCollection<PublicResourceBlockView> resourceBlocks,
        IReadOnlyCollection<ConfirmedAppointmentBusyTimeView> confirmedBusyTimes,
        DateTimeOffset earliestBookableStartUtc,
        int slotIntervalMinutes,
        int maxSlots,
        // GIZLILIK: isletme "personel isimlerini gizle" (HideNames) secmisse slot yanitinda
        // personel ADI GONDERILMEZ. Bkz. asagidaki kullanim.
        bool showStaffNames)
    {
        List<PublicSlotResponse> slots = [];
        DateTime opensAtLocal = date.ToDateTime(workingHours.OpensAt, DateTimeKind.Unspecified);
        DateTime closesAtLocal = date.ToDateTime(workingHours.ClosesAt, DateTimeKind.Unspecified);
        DateTime latestStartLocal = closesAtLocal.AddMinutes(-durationMinutes);

        for (DateTime localStart = opensAtLocal;
            localStart <= latestStartLocal && slots.Count < maxSlots;
            localStart = localStart.AddMinutes(slotIntervalMinutes))
        {
            DateTime localEnd = localStart.AddMinutes(durationMinutes);

            // DST ileri sarma boslugundaki yerel saatler gercekte yoktur -> slot uretilmez
            // (ConvertTimeToUtc bu degerlerde exception firlatir). Belirsiz (geri sarma) saatler
            // standart saat olarak yorumlanir ve exception uretmez.
            if (timeZoneInfo.IsInvalidTime(localStart) || timeZoneInfo.IsInvalidTime(localEnd))
            {
                continue;
            }

            DateTimeOffset startUtc = PublicTimeZoneResolver.ConvertLocalToUtc(localStart, timeZoneInfo);
            DateTimeOffset endUtc = PublicTimeZoneResolver.ConvertLocalToUtc(localEnd, timeZoneInfo);

            if (startUtc <= earliestBookableStartUtc || endUtc <= startUtc)
            {
                continue;
            }

            PublicSlotStaffResponse[] availableStaff = staffCandidates
                .Where(staff => IsStaffAvailable(
                    staff.Id,
                    startUtc,
                    endUtc,
                    staffUnavailableTimes,
                    confirmedBusyTimes))
                // GIZLILIK ACIGI FIX: burada `staff.DisplayName` KOSULSUZ gonderiliyordu.
                // Isletme "personel isimlerini gizle" (HideNames) secse bile /slots ucu,
                // ANONIM cagriya personel ADLARINI donduruyordu. /profile dogru davranip
                // personel listesini bos donerken, /slots ayni ismi sizdiriyordu -- yani ayar
                // BIR YANILSAMAYDI: salon isimleri gizlediğini sanirken herkes tek bir curl ile
                // alabiliyordu.
                //
                // Salonlar bu ayari genelde BILINCLI yapar (personel avlanmasini onlemek yaygin
                // bir sebep). "Frontend zaten basmiyor" bir gizlilik kontrolu DEGILDIR -- API
                // dogrudan cagrilabilir. Kisit BURADA olmali.
                //
                // Id KORUNUR: opak bir GUID kimlik sizdirmaz ve slot secimi/rezervasyon buna
                // dayanir (staffMemberId nullable, ama musteri secebiliyorsa Id gerekir).
                // Sizan sey ISIMDI; giden de o.
                .Select(staff => new PublicSlotStaffResponse(
                    staff.Id,
                    showStaffNames ? staff.DisplayName : string.Empty))
                .ToArray();

            if (availableStaff.Length == 0)
            {
                continue;
            }

            PublicSlotResourceResponse[] availableResources = resourceCandidates
                .Where(resource => IsResourceAvailable(
                    resource.Id,
                    startUtc,
                    endUtc,
                    resourceBlocks,
                    confirmedBusyTimes))
                .Select(resource => new PublicSlotResourceResponse(
                    resource.Id,
                    resource.ResourceTypeId,
                    resource.DisplayName))
                .ToArray();

            if (availableResources.Length == 0)
            {
                continue;
            }

            slots.Add(new PublicSlotResponse(
                startUtc,
                endUtc,
                localStart,
                localEnd,
                availableStaff));
        }

        return slots;
    }

    private static PublicSlotSearchResponse CreateResponse(
        PublicBusinessCompositionContext business,
        PublicBusinessBranchContext branch,
        PublicSlotSearchRequest request,
        IReadOnlyCollection<Guid> requestedVariantIds,
        int durationMinutes,
        IReadOnlyCollection<PublicSlotResponse> slots)
    {
        return new PublicSlotSearchResponse(
            business.Slug,
            branch.Slug,
            branch.TimeZoneId,
            request.Date,
            durationMinutes,
            requestedVariantIds,
            slots);
    }

    private static PublicStaffMemberView[] GetStaffCandidates(
        PublicBusinessBranchContext branch,
        Guid? staffMemberId,
        Guid[] requiredSkillIds)
    {
        IEnumerable<PublicStaffMemberView> staffMembers = branch.StaffMembers;

        if (staffMemberId is not null)
        {
            staffMembers = staffMembers.Where(entity => entity.Id == staffMemberId);
        }

        if (requiredSkillIds.Length > 0)
        {
            staffMembers = staffMembers.Where(entity =>
                requiredSkillIds.All(requiredSkillId => entity.SkillIds.Contains(requiredSkillId)));
        }

        return staffMembers.ToArray();
    }

    private static bool IsStaffAvailable(
        Guid staffMemberId,
        DateTimeOffset startUtc,
        DateTimeOffset endUtc,
        IReadOnlyCollection<StaffUnavailableTimeView> staffUnavailableTimes,
        IReadOnlyCollection<ConfirmedAppointmentBusyTimeView> confirmedBusyTimes)
    {
        return !staffUnavailableTimes.Any(entity =>
                entity.StaffMemberId == staffMemberId
                && Overlaps(startUtc, endUtc, entity.StartUtc, entity.EndUtc))
            && !confirmedBusyTimes.Any(entity =>
                entity.StaffMemberId == staffMemberId
                && Overlaps(startUtc, endUtc, entity.StartUtc, entity.EndUtc));
    }

    private static bool IsResourceAvailable(
        Guid resourceId,
        DateTimeOffset startUtc,
        DateTimeOffset endUtc,
        IReadOnlyCollection<PublicResourceBlockView> resourceBlocks,
        IReadOnlyCollection<ConfirmedAppointmentBusyTimeView> confirmedBusyTimes)
    {
        return !resourceBlocks.Any(entity =>
                entity.ResourceId == resourceId
                && Overlaps(startUtc, endUtc, entity.StartUtc, entity.EndUtc))
            && !confirmedBusyTimes.Any(entity =>
                entity.ResourceId == resourceId
                && Overlaps(startUtc, endUtc, entity.StartUtc, entity.EndUtc));
    }

    private static bool Overlaps(
        DateTimeOffset startUtc,
        DateTimeOffset endUtc,
        DateTimeOffset busyStartUtc,
        DateTimeOffset busyEndUtc)
    {
        return startUtc < busyEndUtc && endUtc > busyStartUtc;
    }

}
