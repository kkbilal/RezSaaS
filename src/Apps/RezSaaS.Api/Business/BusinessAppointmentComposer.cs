using System.Security.Claims;
using System.Globalization;
using RezSaaS.Api.Booking;
using RezSaaS.Api.Idempotency;
using RezSaaS.BuildingBlocks.Paging;
using RezSaaS.BuildingBlocks.Tenancy;
using RezSaaS.Modules.Availability.Application;
using RezSaaS.Modules.Booking.Application;
using RezSaaS.Modules.Catalog.Application;
using RezSaaS.Modules.Identity.Application;
using RezSaaS.Modules.Organization.Application;
using RezSaaS.Modules.Resources.Application;
using RezSaaS.Modules.TenantManagement.Application;

namespace RezSaaS.Api.Business;

public sealed class BusinessAppointmentComposer
{
    private const string Forbidden = "BUSINESS_APPOINTMENT_FORBIDDEN";
    private const string InvalidStatus = "BUSINESS_APPOINTMENT_INVALID_STATUS";
    private const string InvalidTimeRange = "BUSINESS_APPOINTMENT_INVALID_TIME_RANGE";
    private const string MissingTenantContext = "MISSING_TENANT_CONTEXT";
    private const string NotFound = "BUSINESS_APPOINTMENT_NOT_FOUND";
    private const string Unauthorized = "BUSINESS_APPOINTMENT_UNAUTHORIZED";
    private const string InvalidReason = "APPOINTMENT_INVALID_REASON";
    private const string InvalidTimeRangeOperation = "APPOINTMENT_INVALID_TIME_RANGE";
    private const string RebookDurationMismatch = "APPOINTMENT_REBOOK_DURATION_MISMATCH";
    private const string RebookInPast = "APPOINTMENT_REBOOK_IN_PAST";

    /// <summary>fromUtc verilmezse liste penceresi bu kadar gun geriden baslar (BIZ-11).</summary>
    private const int DefaultLookbackDays = 7;

    /// <summary>Hicbir aralik verilmezse pencere simdiden bu kadar gun ileriye uzanir.</summary>
    private const int DefaultLookaheadDays = 30;

    /// <summary>Yalnizca fromUtc verilirse (takvim) pencere uzunlugu.</summary>
    private const int DefaultWindowDaysFromExplicitStart = 7;

    private readonly TenantBookingAuthorizationService authorizationService;
    private readonly CustomerAccountLookupService customerAccountLookupService;
    private readonly BusinessEntityLabelQueryService labelQueryService;
    private readonly BusinessAppointmentOperationService operationService;
    private readonly BusinessAppointmentQueryService queryService;
    private readonly ResourceLabelQueryService resourceLabelQueryService;
    private readonly BookingTargetValidator targetValidator;
    private readonly ITenantContextAccessor tenantContextAccessor;
    private readonly TimeProvider timeProvider;

    public BusinessAppointmentComposer(
        TenantBookingAuthorizationService authorizationService,
        BusinessAppointmentQueryService queryService,
        BusinessAppointmentOperationService operationService,
        CustomerAccountLookupService customerAccountLookupService,
        BusinessEntityLabelQueryService labelQueryService,
        ResourceLabelQueryService resourceLabelQueryService,
        StaffManagementService staffManagementService,
        StaffSkillService staffSkillService,
        ResourceManagementService resourceManagementService,
        PublicResourceAvailabilityQueryService resourceAvailabilityQueryService,
        AvailabilityQueryService availabilityQueryService,
        PublicCatalogSchedulingService catalogSchedulingService,
        ITenantContextAccessor tenantContextAccessor,
        TimeProvider timeProvider)
    {
        this.authorizationService = authorizationService;
        this.queryService = queryService;
        this.operationService = operationService;
        this.customerAccountLookupService = customerAccountLookupService;
        this.labelQueryService = labelQueryService;
        this.resourceLabelQueryService = resourceLabelQueryService;
        this.tenantContextAccessor = tenantContextAccessor;
        this.timeProvider = timeProvider;
        targetValidator = new BookingTargetValidator(
            staffManagementService,
            staffSkillService,
            resourceManagementService,
            resourceAvailabilityQueryService,
            availabilityQueryService,
            catalogSchedulingService,
            labelQueryService);
    }

    public async Task<BusinessAppointmentListResult> GetAsync(
        ClaimsPrincipal user,
        Guid? branchId,
        string? status,
        DateTimeOffset? fromUtc,
        DateTimeOffset? toUtc,
        int? page,
        int? pageSize,
        CancellationToken cancellationToken = default)
    {
        if (!TryGetUserAccountId(user, out Guid userAccountId))
        {
            return BusinessAppointmentListResult.Failure(
                BusinessAppointmentOutcome.Unauthorized,
                Unauthorized);
        }

        if (tenantContextAccessor.TenantId is not { } tenantId)
        {
            return BusinessAppointmentListResult.Failure(
                BusinessAppointmentOutcome.BadRequest,
                MissingTenantContext);
        }

        if (!AppointmentStatusFilter.IsValidOrEmpty(status))
        {
            return BusinessAppointmentListResult.Failure(
                BusinessAppointmentOutcome.BadRequest,
                InvalidStatus);
        }

        // Varsayilan pencere: simdi - 7 gun .. simdi + 30 gun (BIZ-11). Dun kapatilmamis
        // (Tamamla/Gelmedi bekleyen) randevular ve yakin gecmis boylece listede kalir.
        // TimeProvider kullanilir (DateTime.UtcNow degil); gelen degerler UTC'ye normalize
        // edilir -- Npgsql timestamptz yalnizca sifir offset kabul eder (RTA-06).
        DateTimeOffset nowUtc = timeProvider.GetUtcNow();
        DateTimeOffset rangeStartUtc =
            fromUtc?.ToUniversalTime() ?? nowUtc.AddDays(-DefaultLookbackDays);
        DateTimeOffset rangeEndUtc = toUtc?.ToUniversalTime()
            ?? (fromUtc is null
                ? nowUtc.AddDays(DefaultLookaheadDays)
                : rangeStartUtc.AddDays(DefaultWindowDaysFromExplicitStart));

        if (rangeEndUtc <= rangeStartUtc)
        {
            return BusinessAppointmentListResult.Failure(
                BusinessAppointmentOutcome.BadRequest,
                InvalidTimeRange);
        }

        if (!await authorizationService.CanManageAppointmentRequestsAsync(
            tenantId,
            userAccountId,
            branchId,
            cancellationToken))
        {
            return BusinessAppointmentListResult.Failure(
                BusinessAppointmentOutcome.Forbidden,
                Forbidden);
        }

        PagedResult<BusinessAppointmentListItemView> paged =
            await queryService.GetAsync(
                new BusinessAppointmentQuery(
                    branchId,
                    status,
                    rangeStartUtc,
                    rangeEndUtc,
                    page ?? 1,
                    pageSize ?? PageRequest.DefaultPageSize),
                cancellationToken);

        return BusinessAppointmentListResult.SuccessPaged(
            await ToResponsesAsync(paged.Items, cancellationToken),
            paged.TotalCount,
            paged.Page,
            paged.PageSize);
    }

    public async Task<BusinessAppointmentListResult> GetByIdAsync(
        ClaimsPrincipal user,
        Guid appointmentId,
        CancellationToken cancellationToken = default)
    {
        BusinessAppointmentOutcome authOutcome = await AuthorizeAppointmentAsync(
            user,
            appointmentId,
            cancellationToken);

        if (authOutcome != BusinessAppointmentOutcome.Success)
        {
            return BusinessAppointmentListResult.Failure(
                authOutcome,
                authOutcome == BusinessAppointmentOutcome.NotFound ? NotFound : Forbidden);
        }

        BusinessAppointmentListItemView? appointment =
            await queryService.GetByIdAsync(appointmentId, cancellationToken);

        if (appointment is null)
        {
            return BusinessAppointmentListResult.Failure(
                BusinessAppointmentOutcome.NotFound,
                NotFound);
        }

        return BusinessAppointmentListResult.Success(
            await ToResponsesAsync([appointment], cancellationToken));
    }

    public async Task<BusinessAppointmentOperationResult> CancelAsync(
        ClaimsPrincipal user,
        Guid appointmentId,
        BusinessAppointmentCancelRequest request,
        string? idempotencyKey,
        CancellationToken cancellationToken = default)
    {
        return await ExecuteAsync(
            user,
            appointmentId,
            "business.appointment.cancel",
            idempotencyKey,
            ["reason", NormalizeMaterial(request.Reason)],
            (actorId, context, token) => operationService.CancelAsync(
                appointmentId,
                actorId,
                request.Reason,
                context,
                token),
            cancellationToken);
    }

    public async Task<BusinessAppointmentOperationResult> CompleteAsync(
        ClaimsPrincipal user,
        Guid appointmentId,
        BusinessAppointmentCompleteRequest request,
        string? idempotencyKey,
        CancellationToken cancellationToken = default)
    {
        return await ExecuteAsync(
            user,
            appointmentId,
            "business.appointment.complete",
            idempotencyKey,
            ["note", NormalizeMaterial(request.Note)],
            (actorId, context, token) => operationService.CompleteAsync(
                appointmentId,
                actorId,
                request.Note,
                context,
                token),
            cancellationToken);
    }

    public async Task<BusinessAppointmentOperationResult> MarkNoShowAsync(
        ClaimsPrincipal user,
        Guid appointmentId,
        BusinessAppointmentNoShowRequest request,
        string? idempotencyKey,
        CancellationToken cancellationToken = default)
    {
        return await ExecuteAsync(
            user,
            appointmentId,
            "business.appointment.no-show",
            idempotencyKey,
            ["reason", NormalizeMaterial(request.Reason)],
            (actorId, context, token) => operationService.MarkNoShowAsync(
                appointmentId,
                actorId,
                request.Reason,
                context,
                token),
            cancellationToken);
    }

    public async Task<BusinessAppointmentOperationResult> UpdateNoteAsync(
        ClaimsPrincipal user,
        Guid appointmentId,
        BusinessAppointmentNoteRequest request,
        string? idempotencyKey,
        CancellationToken cancellationToken = default)
    {
        return await ExecuteAsync(
            user,
            appointmentId,
            "business.appointment.note",
            idempotencyKey,
            ["note", NormalizeMaterial(request.Note)],
            (actorId, context, token) => operationService.UpdateNoteAsync(
                appointmentId,
                actorId,
                request.Note,
                context,
                token),
            cancellationToken);
    }

    public async Task<BusinessAppointmentOperationResult> RebookAsync(
        ClaimsPrincipal user,
        Guid appointmentId,
        BusinessAppointmentRebookRequest request,
        string? idempotencyKey,
        CancellationToken cancellationToken = default)
    {
        DateTimeOffset startUtc = request.StartUtc.ToUniversalTime();
        DateTimeOffset? endUtc = request.EndUtc?.ToUniversalTime();

        return await ExecuteAsync(
            user,
            appointmentId,
            "business.appointment.rebook",
            idempotencyKey,
            [
                "start", startUtc.ToUnixTimeMilliseconds().ToString(CultureInfo.InvariantCulture),
                "end", endUtc?.ToUnixTimeMilliseconds().ToString(CultureInfo.InvariantCulture) ?? "derived",
                "staff", request.StaffMemberId?.ToString("D") ?? "existing",
                "resource", request.ResourceId?.ToString("D") ?? "existing",
                "reason", NormalizeMaterial(request.Reason),
            ],
            async (actorId, context, token) =>
            {
                string? validationError = await ValidateRebookAsync(
                    appointmentId,
                    request,
                    startUtc,
                    endUtc,
                    token);

                if (validationError is not null)
                {
                    return AppointmentOperationResult.Failure(validationError);
                }

                return await operationService.RebookAsync(
                    appointmentId,
                    actorId,
                    startUtc,
                    endUtc,
                    request.StaffMemberId,
                    request.ResourceId,
                    request.Reason,
                    context,
                    token);
            },
            cancellationToken);
    }

    /// <summary>
    /// Rebook hedefini Booking servisine gitmeden once dogrular (RTA-01 / BIZ-14): gecmis
    /// zaman, sure uyumsuzlugu, personel/kaynak varligi + sube + durum, yetkinlik, kaynak turu,
    /// calisma saatleri, personel musaitsizligi ve kaynak bloku. Onayli randevu cakismasi ve
    /// randevu durumu Booking servisinde satir kilidi altinda tekrar kontrol edilir.
    /// </summary>
    private async Task<string?> ValidateRebookAsync(
        Guid appointmentId,
        BusinessAppointmentRebookRequest request,
        DateTimeOffset startUtc,
        DateTimeOffset? endUtc,
        CancellationToken cancellationToken)
    {
        if (!BusinessAppointmentOperationService.IsValidReason(request.Reason))
        {
            return InvalidReason;
        }

        BusinessAppointmentListItemView? appointment =
            await queryService.GetByIdAsync(appointmentId, cancellationToken);

        // Kapali (or. zaten Rebooked) randevuda karar Booking servisine birakilir: ayni
        // Idempotency-Key + govde replay edilir, digerleri APPOINTMENT_ALREADY_CLOSED alir.
        if (appointment is null
            || !string.Equals(appointment.Status, "Confirmed", StringComparison.Ordinal))
        {
            return null;
        }

        if (startUtc <= timeProvider.GetUtcNow())
        {
            return RebookInPast;
        }

        int totalDurationMinutes = appointment.Lines.Sum(line => line.DurationMinutes);
        DateTimeOffset targetEndUtc;

        if (endUtc is { } explicitEndUtc)
        {
            if (explicitEndUtc <= startUtc)
            {
                return InvalidTimeRangeOperation;
            }

            if (totalDurationMinutes > 0
                && explicitEndUtc - startUtc != TimeSpan.FromMinutes(totalDurationMinutes))
            {
                return RebookDurationMismatch;
            }

            targetEndUtc = explicitEndUtc;
        }
        else
        {
            if (totalDurationMinutes <= 0)
            {
                return InvalidTimeRangeOperation;
            }

            targetEndUtc = startUtc.AddMinutes(totalDurationMinutes);
        }

        return await targetValidator.ValidateRebookTargetAsync(
            appointment.BranchId,
            request.StaffMemberId ?? appointment.StaffMemberId,
            request.ResourceId ?? appointment.ResourceId,
            appointment.Lines.Select(line => line.ServiceVariantId).Distinct().ToArray(),
            startUtc,
            targetEndUtc,
            cancellationToken);
    }

    private async Task<BusinessAppointmentOperationResult> ExecuteAsync(
        ClaimsPrincipal user,
        Guid appointmentId,
        string operation,
        string? idempotencyKey,
        string[] requestMaterialParts,
        Func<Guid, BookingIdempotencyContext?, CancellationToken, Task<AppointmentOperationResult>> execute,
        CancellationToken cancellationToken)
    {
        if (!TryGetUserAccountId(user, out Guid userAccountId))
        {
            return BusinessAppointmentOperationResult.Failure(
                BusinessAppointmentOutcome.Unauthorized,
                Unauthorized);
        }

        BusinessAppointmentOutcome authOutcome = await AuthorizeAppointmentAsync(
            user,
            appointmentId,
            cancellationToken);

        if (authOutcome != BusinessAppointmentOutcome.Success)
        {
            return BusinessAppointmentOperationResult.Failure(
                authOutcome,
                authOutcome == BusinessAppointmentOutcome.NotFound ? NotFound : Forbidden);
        }

        if (!BookingIdempotencyContextFactory.TryCreate(
            idempotencyKey,
            CreateIdempotencyMaterial(appointmentId, operation, requestMaterialParts),
            out BookingIdempotencyContext? idempotency,
            out string? idempotencyErrorCode))
        {
            return BusinessAppointmentOperationResult.Failure(
                BusinessAppointmentOutcome.BadRequest,
                idempotencyErrorCode!);
        }

        AppointmentOperationResult result = await execute(
            userAccountId,
            idempotency,
            cancellationToken);

        if (!result.Succeeded)
        {
            return BusinessAppointmentOperationResult.Failure(
                ToOutcome(result.ErrorCode),
                result.ErrorCode ?? "BUSINESS_APPOINTMENT_OPERATION_FAILED");
        }

        return BusinessAppointmentOperationResult.Success(
            new BusinessAppointmentOperationResponse(
                result.AppointmentId!.Value,
                result.RelatedAppointmentId,
                result.Status!));
    }

    private async Task<BusinessAppointmentOutcome> AuthorizeAppointmentAsync(
        ClaimsPrincipal user,
        Guid appointmentId,
        CancellationToken cancellationToken)
    {
        if (!TryGetUserAccountId(user, out Guid userAccountId))
        {
            return BusinessAppointmentOutcome.Unauthorized;
        }

        if (tenantContextAccessor.TenantId is not { } tenantId)
        {
            return BusinessAppointmentOutcome.BadRequest;
        }

        BusinessAppointmentAuthorizationContext? authorizationContext =
            await queryService.GetAuthorizationContextAsync(appointmentId, cancellationToken);

        if (authorizationContext is null)
        {
            return BusinessAppointmentOutcome.NotFound;
        }

        return await authorizationService.CanManageAppointmentRequestsAsync(
            tenantId,
            userAccountId,
            authorizationContext.BranchId,
            cancellationToken)
            ? BusinessAppointmentOutcome.Success
            : BusinessAppointmentOutcome.Forbidden;
    }

    private async Task<IReadOnlyCollection<BusinessAppointmentResponse>> ToResponsesAsync(
        IReadOnlyCollection<BusinessAppointmentListItemView> appointments,
        CancellationToken cancellationToken)
    {
        IReadOnlyDictionary<Guid, CustomerAccountMaskView> customers =
            await customerAccountLookupService.GetMaskedProfilesAsync(
                appointments.Select(entity => entity.CustomerUserAccountId).ToArray(),
                cancellationToken);
        IReadOnlyDictionary<Guid, BranchLabelView> branches =
            await labelQueryService.GetBranchLabelsAsync(
                appointments.Select(entity => entity.BranchId).ToArray(),
                cancellationToken);
        IReadOnlyDictionary<Guid, StaffMemberLabelView> staffMembers =
            await labelQueryService.GetStaffMemberLabelsAsync(
                appointments.Select(entity => entity.StaffMemberId).ToArray(),
                cancellationToken);
        IReadOnlyDictionary<Guid, ResourceLabelView> resources =
            await resourceLabelQueryService.GetResourceLabelsAsync(
                appointments.Select(entity => entity.ResourceId).ToArray(),
                cancellationToken);

        return appointments
            .Select(entity =>
            {
                customers.TryGetValue(entity.CustomerUserAccountId, out CustomerAccountMaskView? customer);
                branches.TryGetValue(entity.BranchId, out BranchLabelView? branch);
                staffMembers.TryGetValue(entity.StaffMemberId, out StaffMemberLabelView? staff);
                resources.TryGetValue(entity.ResourceId, out ResourceLabelView? resource);

                return new BusinessAppointmentResponse(
                    entity.Id,
                    entity.AppointmentRequestId,
                    new BusinessAppointmentRequestCustomerResponse(
                        entity.CustomerUserAccountId,
                        customer?.MaskedEmail ?? string.Empty,
                        customer?.MaskedPhone ?? string.Empty),
                    entity.BranchId,
                    branch?.DisplayName ?? string.Empty,
                    branch?.TimeZoneId ?? string.Empty,
                    entity.StaffMemberId,
                    staff?.DisplayName ?? string.Empty,
                    entity.ResourceId,
                    resource?.DisplayName ?? string.Empty,
                    entity.StartUtc,
                    entity.EndUtc,
                    entity.Status,
                    entity.BusinessNote,
                    entity.CancelledAtUtc,
                    entity.CancellationReason,
                    entity.CompletedAtUtc,
                    entity.CompletionNote,
                    entity.NoShowAtUtc,
                    entity.NoShowReason,
                    entity.RebookedFromAppointmentId,
                    entity.RebookedToAppointmentId,
                    entity.RebookedAtUtc,
                    entity.RebookReason,
                    entity.Lines
                        .Select(line => new BusinessAppointmentLineResponse(
                            line.ServiceVariantId,
                            line.ServiceNameSnapshot,
                            line.DurationMinutes,
                            line.PriceAmount,
                            line.CurrencyCode))
                        .ToArray());
            })
            .ToArray();
    }

    private static BusinessAppointmentOutcome ToOutcome(string? errorCode)
    {
        return errorCode switch
        {
            "APPOINTMENT_NOT_FOUND" => BusinessAppointmentOutcome.NotFound,
            "APPOINTMENT_ALREADY_CLOSED" => BusinessAppointmentOutcome.Conflict,
            "APPOINTMENT_COMPLETE_TOO_EARLY" => BusinessAppointmentOutcome.Conflict,
            "APPOINTMENT_CONFLICT" => BusinessAppointmentOutcome.Conflict,
            "APPOINTMENT_INVALID_REASON" => BusinessAppointmentOutcome.BadRequest,
            "APPOINTMENT_INVALID_REQUEST" => BusinessAppointmentOutcome.BadRequest,
            "APPOINTMENT_INVALID_TIME_RANGE" => BusinessAppointmentOutcome.BadRequest,
            "APPOINTMENT_NO_SHOW_TOO_EARLY" => BusinessAppointmentOutcome.Conflict,
            "APPOINTMENT_REBOOK_DURATION_MISMATCH" => BusinessAppointmentOutcome.BadRequest,
            "APPOINTMENT_REBOOK_IN_PAST" => BusinessAppointmentOutcome.BadRequest,
            BookingTargetValidator.StaffInvalid => BusinessAppointmentOutcome.BadRequest,
            BookingTargetValidator.ResourceInvalid => BusinessAppointmentOutcome.BadRequest,
            BookingTargetValidator.StaffInactive => BusinessAppointmentOutcome.Conflict,
            BookingTargetValidator.StaffSkillMissing => BusinessAppointmentOutcome.Conflict,
            BookingTargetValidator.StaffUnavailable => BusinessAppointmentOutcome.Conflict,
            BookingTargetValidator.ResourceUnavailable => BusinessAppointmentOutcome.Conflict,
            BookingTargetValidator.ResourceTypeMismatch => BusinessAppointmentOutcome.Conflict,
            BookingTargetValidator.OutsideWorkingHours => BusinessAppointmentOutcome.Conflict,
            "IDEMPOTENCY_KEY_REUSED" => BusinessAppointmentOutcome.Conflict,
            "MISSING_TENANT_CONTEXT" => BusinessAppointmentOutcome.BadRequest,
            _ => BusinessAppointmentOutcome.BadRequest,
        };
    }

    private static string CreateIdempotencyMaterial(
        Guid appointmentId,
        string operation,
        IReadOnlyCollection<string> parts)
    {
        return string.Join(
            "|",
            new[]
                {
                    $"appointment={appointmentId:D}",
                    $"operation={operation}",
                }
                .Concat(parts));
    }

    private static string NormalizeMaterial(string? value)
    {
        return string.IsNullOrWhiteSpace(value) ? string.Empty : value.Trim();
    }

    private static bool TryGetUserAccountId(
        ClaimsPrincipal user,
        out Guid userAccountId)
    {
        string? rawUserId = user.FindFirst("sub")?.Value
            ?? user.FindFirst(ClaimTypes.NameIdentifier)?.Value;

        return Guid.TryParse(rawUserId, out userAccountId);
    }
}
