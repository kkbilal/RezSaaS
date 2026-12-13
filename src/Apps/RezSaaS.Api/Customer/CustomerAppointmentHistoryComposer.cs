using System.Security.Claims;
using RezSaaS.BuildingBlocks.Paging;
using RezSaaS.BuildingBlocks.Tenancy;
using RezSaaS.Modules.Booking.Application;
using RezSaaS.Modules.Organization.Application;
using RezSaaS.Modules.TenantManagement.Application;

namespace RezSaaS.Api.Customer;

public sealed class CustomerAppointmentHistoryComposer
{
    private const string InvalidStatus = "CUSTOMER_APPOINTMENT_HISTORY_INVALID_STATUS";
    private const string Unauthorized = "CUSTOMER_APPOINTMENT_HISTORY_UNAUTHORIZED";

    private readonly BusinessEntityLabelQueryService businessEntityLabelQueryService;
    private readonly ConfirmedAppointmentQueryService confirmedAppointmentQueryService;
    private readonly CustomerAppointmentRequestQueryService customerAppointmentRequestQueryService;
    private readonly CustomerBookingTenantScopeQueryService customerBookingTenantScopeQueryService;
    private readonly TenantLifecycleQueryService tenantLifecycleQueryService;
    private readonly ITenantContextAccessor tenantContextAccessor;

    public CustomerAppointmentHistoryComposer(
        TenantLifecycleQueryService tenantLifecycleQueryService,
        BusinessEntityLabelQueryService businessEntityLabelQueryService,
        CustomerAppointmentRequestQueryService customerAppointmentRequestQueryService,
        CustomerBookingTenantScopeQueryService customerBookingTenantScopeQueryService,
        ConfirmedAppointmentQueryService confirmedAppointmentQueryService,
        ITenantContextAccessor tenantContextAccessor)
    {
        this.tenantLifecycleQueryService = tenantLifecycleQueryService;
        this.businessEntityLabelQueryService = businessEntityLabelQueryService;
        this.customerAppointmentRequestQueryService = customerAppointmentRequestQueryService;
        this.customerBookingTenantScopeQueryService = customerBookingTenantScopeQueryService;
        this.confirmedAppointmentQueryService = confirmedAppointmentQueryService;
        this.tenantContextAccessor = tenantContextAccessor;
    }

    public async Task<CustomerAppointmentHistoryResult> GetAsync(
        ClaimsPrincipal user,
        string? status,
        int? page,
        int? pageSize,
        CancellationToken cancellationToken = default)
    {
        if (!TryGetUserAccountId(user, out Guid customerUserAccountId))
        {
            return CustomerAppointmentHistoryResult.Failure(
                CustomerAppointmentHistoryOutcome.Unauthorized,
                Unauthorized);
        }

        // BUG FIX: burada AppointmentRequestStatusFilter kullaniliyordu -- yani yalnizca TALEP
        // statuleri gecerli sayiliyordu. Bu uc TEK listede IKI aggregate donuyor ve iki status
        // enum'unun KESISIMI BOS:
        //   Talep    : PendingApproval, Approved, Declined, Expired, Superseded, CancelledByCustomer
        //   Randevu  : Confirmed, Cancelled, Completed, NoShow, Rebooked
        // Sonuc: ?status=Confirmed -> 400; ?status=PendingApproval -> 200 ama randevular BOS.
        // Yani HANGI DEGERI VERIRSENIZ VERIN randevular gecmiste HIC GORUNMUYORDU.
        if (!CustomerHistoryStatusFilter.IsValidOrEmpty(status))
        {
            return CustomerAppointmentHistoryResult.Failure(
                CustomerAppointmentHistoryOutcome.BadRequest,
                InvalidStatus);
        }

        (int normalizedPage, int normalizedPageSize, int skip) = PageRequest.Normalize(page, pageSize);

        // Bellek-ici capraz-tenant toplama: her tenant'tan istenen SAYFA PENCERESINI (skip+size)
        // dolduracak kadar sinirli veri cek. Fan-out sinirli kalir; secili sayfa merge sonrasi
        // dolar. (Cok derin sayfalarda skip buyudukce tenant-basi cekim buyur -- offset MVP'nin
        // bilinen sartidir; yuksek hacim icin ileride keyset cursor'a gecilebilir.)
        int perTenantFetch = skip + normalizedPageSize;
        List<CustomerAppointmentHistoryItemResponse> items = [];

        // F3: TUM aktif tenant'lari dolasmak (O(5N) fan-out) yerine, yalniz musterinin
        // randevu/talep TASIDIGI tenant'lari al ve aktiflerle KESISTIR. Askidaki tenant'in
        // verisi (aktif degilse) gizli kalir; kullanilmayan tenant'lar icin sorgu kosulmaz.
        IReadOnlyCollection<Guid> relevantTenantIds =
            await customerBookingTenantScopeQueryService.GetTenantIdsForCustomerAsync(
                customerUserAccountId,
                cancellationToken);
        HashSet<Guid> activeTenantIds =
            (await tenantLifecycleQueryService.GetTenantIdsAsync(cancellationToken: cancellationToken))
                .ToHashSet();
        Guid[] tenantIds = relevantTenantIds
            .Where(activeTenantIds.Contains)
            .ToArray();
        Guid? previousTenantId = tenantContextAccessor.TenantId;

        try
        {
            foreach (Guid tenantId in tenantIds)
            {
                tenantContextAccessor.TenantId = tenantId;
                BusinessLabelView? business =
                    await businessEntityLabelQueryService.GetBusinessLabelAsync(cancellationToken);

                if (business is null)
                {
                    continue;
                }

                IReadOnlyDictionary<Guid, BranchLabelView> branches =
                    await businessEntityLabelQueryService.GetAllBranchLabelsAsync(cancellationToken);
                Guid[] branchIds = branches.Keys.ToArray();

                if (branchIds.Length == 0)
                {
                    continue;
                }

                IReadOnlyCollection<CustomerConfirmedAppointmentView> appointments =
                    await confirmedAppointmentQueryService.GetOwnAsync(
                        customerUserAccountId,
                        branchIds,
                        // BUG FIX: status BURAYA HIC GECIRILMIYORDU. Yalnizca taleplere
                        // uygulaniyordu, randevulara degil -> ?status=X gonderilse bile TUM
                        // randevular donuyordu ve /hesabim sekmeleri yanlis veri gosteriyordu.
                        status,
                        perTenantFetch,
                        cancellationToken);
                HashSet<Guid> appointmentRequestIdsWithAppointment = appointments
                    .Select(entity => entity.AppointmentRequestId)
                    .OfType<Guid>()
                    .ToHashSet();
                IReadOnlyCollection<CustomerAppointmentRequestView> requests =
                    await customerAppointmentRequestQueryService.GetOwnAsync(
                        customerUserAccountId,
                        branchIds,
                        status,
                        perTenantFetch,
                        cancellationToken);
                IReadOnlyDictionary<Guid, StaffMemberLabelView> staffMembers =
                    await businessEntityLabelQueryService.GetStaffMemberLabelsAsync(
                        requests.Select(entity => entity.StaffMemberId)
                            .Concat(appointments.Select(entity => entity.StaffMemberId))
                            .ToArray(),
                        cancellationToken);

                items.AddRange(appointments.Select(entity =>
                    ToAppointmentResponse(business, branches, staffMembers, entity)));
                items.AddRange(requests
                    .Where(entity => !appointmentRequestIdsWithAppointment.Contains(entity.Id))
                    .Select(entity => ToRequestResponse(business, branches, staffMembers, entity)));
            }
        }
        finally
        {
            tenantContextAccessor.TenantId = previousTenantId;
        }

        // Deterministik sira: StartUtc DESC + benzersiz tie-break. Randevu -> AppointmentId,
        // talep -> AppointmentRequestId (bir taraf her zaman dolu) -> ayni StartUtc'de kararli.
        CustomerAppointmentHistoryItemResponse[] ordered = items
            .OrderByDescending(entity => entity.StartUtc)
            .ThenByDescending(entity =>
                entity.AppointmentId ?? entity.AppointmentRequestId ?? Guid.Empty)
            .ToArray();

        return CustomerAppointmentHistoryResult.SuccessPaged(
            ordered.Skip(skip).Take(normalizedPageSize).ToArray(),
            ordered.Length,
            normalizedPage,
            normalizedPageSize);
    }

    private static CustomerAppointmentHistoryItemResponse ToAppointmentResponse(
        BusinessLabelView business,
        IReadOnlyDictionary<Guid, BranchLabelView> branches,
        IReadOnlyDictionary<Guid, StaffMemberLabelView> staffMembers,
        CustomerConfirmedAppointmentView appointment)
    {
        branches.TryGetValue(appointment.BranchId, out BranchLabelView? branch);
        staffMembers.TryGetValue(appointment.StaffMemberId, out StaffMemberLabelView? staff);

        return new CustomerAppointmentHistoryItemResponse(
            "Appointment",
            appointment.AppointmentRequestId,
            appointment.Id,
            business.Slug,
            business.DisplayName,
            branch?.Slug ?? string.Empty,
            branch?.DisplayName ?? string.Empty,
            branch?.TimeZoneId ?? string.Empty,
            appointment.StaffMemberId,
            staff?.DisplayName ?? string.Empty,
            appointment.StartUtc,
            appointment.EndUtc,
            ExpiresAtUtc: null,
            appointment.Status,
            appointment.Lines
                .Select(line => new CustomerAppointmentHistoryLineResponse(
                    line.ServiceVariantId,
                    line.ServiceNameSnapshot,
                    line.DurationMinutes,
                    line.PriceAmount,
                    line.CurrencyCode))
                .ToArray());
    }

    private static CustomerAppointmentHistoryItemResponse ToRequestResponse(
        BusinessLabelView business,
        IReadOnlyDictionary<Guid, BranchLabelView> branches,
        IReadOnlyDictionary<Guid, StaffMemberLabelView> staffMembers,
        CustomerAppointmentRequestView request)
    {
        branches.TryGetValue(request.BranchId, out BranchLabelView? branch);
        staffMembers.TryGetValue(request.StaffMemberId, out StaffMemberLabelView? staff);

        return new CustomerAppointmentHistoryItemResponse(
            "AppointmentRequest",
            request.Id,
            AppointmentId: null,
            business.Slug,
            business.DisplayName,
            branch?.Slug ?? string.Empty,
            branch?.DisplayName ?? string.Empty,
            branch?.TimeZoneId ?? string.Empty,
            request.StaffMemberId,
            staff?.DisplayName ?? string.Empty,
            request.RequestedStartUtc,
            request.RequestedEndUtc,
            request.ExpiresAtUtc,
            request.Status,
            request.Lines
                .Select(line => new CustomerAppointmentHistoryLineResponse(
                    line.ServiceVariantId,
                    line.ServiceNameSnapshot,
                    line.DurationMinutes,
                    line.PriceAmount,
                    line.CurrencyCode))
                .ToArray());
    }

    private static bool TryGetUserAccountId(
        ClaimsPrincipal user,
        out Guid userAccountId)
    {
        string? rawUserId = user.FindFirstValue("sub")
            ?? user.FindFirstValue(ClaimTypes.NameIdentifier);

        return Guid.TryParse(rawUserId, out userAccountId);
    }
}
