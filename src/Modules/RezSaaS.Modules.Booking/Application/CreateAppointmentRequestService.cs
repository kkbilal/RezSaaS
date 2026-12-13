using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Options;
using RezSaaS.BuildingBlocks.Abuse;
using RezSaaS.BuildingBlocks.Tenancy;
using RezSaaS.Modules.Booking.Domain;
using RezSaaS.Modules.Booking.Infrastructure.Persistence;

namespace RezSaaS.Modules.Booking.Application;

public sealed class CreateAppointmentRequestService
{
    private const string DailyLimitExceeded = "BOOKING_DAILY_LIMIT_EXCEEDED";
    private const string IdempotencyKeyReused = "IDEMPOTENCY_KEY_REUSED";
    private const string InvalidTimeRange = "INVALID_TIME_RANGE";
    private const string LinesRequired = "APPOINTMENT_REQUEST_LINES_REQUIRED";
    private const string MissingTenantContext = "MISSING_TENANT_CONTEXT";
    private const string PendingLimitExceeded = "BOOKING_PENDING_LIMIT_EXCEEDED";
    private const string RequestTooSoon = "APPOINTMENT_REQUEST_TOO_SOON";
    private const string UserSanctioned = "BOOKING_USER_SANCTIONED";
    private const string CreateOperation = "public.appointment-request.create";

    private readonly IAbuseEventRecorder abuseEventRecorder;
    private readonly BookingDbContext dbContext;
    private readonly IOptions<BookingSecurityOptions> options;
    private readonly ITenantContextAccessor tenantContextAccessor;
    private readonly TimeProvider timeProvider;
    private readonly IUserBookingRestrictionEvaluator userBookingRestrictionEvaluator;

    public CreateAppointmentRequestService(
        BookingDbContext dbContext,
        IAbuseEventRecorder abuseEventRecorder,
        IUserBookingRestrictionEvaluator userBookingRestrictionEvaluator,
        IOptions<BookingSecurityOptions> options,
        ITenantContextAccessor tenantContextAccessor,
        TimeProvider timeProvider)
    {
        this.dbContext = dbContext;
        this.abuseEventRecorder = abuseEventRecorder;
        this.userBookingRestrictionEvaluator = userBookingRestrictionEvaluator;
        this.options = options;
        this.tenantContextAccessor = tenantContextAccessor;
        this.timeProvider = timeProvider;
    }

    public async Task<CreateAppointmentRequestResult> CreateAsync(
        CreateAppointmentRequestCommand command,
        CancellationToken cancellationToken = default)
    {
        if (tenantContextAccessor.TenantId is not { } tenantId)
        {
            return CreateAppointmentRequestResult.Failure(MissingTenantContext);
        }

        BookingSecurityOptions securityOptions = options.Value;
        DateTimeOffset now = timeProvider.GetUtcNow();
        TimeSpan responseBuffer = command.ResponseBuffer ?? securityOptions.DefaultResponseBuffer;
        CreateAppointmentRequestResult? idempotentResult =
            await TryReplayCreateAsync(
                tenantId,
                command.CustomerUserAccountId,
                command.Idempotency,
                cancellationToken);

        if (idempotentResult is not null)
        {
            return idempotentResult;
        }

        UserBookingRestriction restriction =
            await userBookingRestrictionEvaluator.EvaluateAsync(
                command.CustomerUserAccountId,
                now,
                cancellationToken);

        if (restriction.IsRestricted)
        {
            return CreateAppointmentRequestResult.Failure(UserSanctioned);
        }

        if (command.RequestedEndUtc <= command.RequestedStartUtc)
        {
            return CreateAppointmentRequestResult.Failure(InvalidTimeRange);
        }

        if (command.RequestedStartUtc <= now.Add(responseBuffer))
        {
            return CreateAppointmentRequestResult.Failure(RequestTooSoon);
        }

        if (command.Lines.Count == 0)
        {
            return CreateAppointmentRequestResult.Failure(LinesRequired);
        }

        // Kullanici basina limitler TUM tenant'lar genelinde sayilir ve count -> insert arasi
        // kullanici kapsamli advisory lock ile siralanir (API-14). Aksi halde ayni hesap her
        // salonda ayri limit kullanabilir; paralel iki istek ayni sayimi gorup limiti asabilir.
        await using Microsoft.EntityFrameworkCore.Storage.IDbContextTransaction transaction =
            await dbContext.Database.BeginTransactionAsync(cancellationToken);

        await AcquireCustomerBookingLockAsync(command.CustomerUserAccountId, cancellationToken);

        // Ayni Idempotency-Key ile cift gonderimde ikinci istek lock'u ilk istegin commit'inden
        // sonra alir; limit sayimi/abuse kaydi yerine ilk sonucu tekrar etmelidir (RVB-01).
        if (command.Idempotency is not null)
        {
            CreateAppointmentRequestResult? lockedReplay = await TryReplayCreateAsync(
                tenantId,
                command.CustomerUserAccountId,
                command.Idempotency,
                cancellationToken);

            if (lockedReplay is not null)
            {
                return lockedReplay;
            }
        }

        DateTimeOffset dayWindowStartUtc = now.AddDays(-1);
        CustomerRequestCounts counts = await CountCustomerRequestsAcrossTenantsAsync(
            command.CustomerUserAccountId,
            dayWindowStartUtc,
            cancellationToken);

        if (counts.Pending >= securityOptions.MaxConcurrentPendingRequestsPerUser)
        {
            await RecordLimitAbuseAsync(
                tenantId,
                command.CustomerUserAccountId,
                "booking.pending_limit_exceeded",
                $$"""{"tenantId":"{{tenantId}}","current":{{counts.Pending}},"max":{{securityOptions.MaxConcurrentPendingRequestsPerUser}}}""",
                now,
                cancellationToken);

            return CreateAppointmentRequestResult.LimitFailure(
                PendingLimitExceeded,
                securityOptions.MaxConcurrentPendingRequestsPerUser,
                counts.Pending,
                windowHours: null);
        }

        if (counts.LastDay >= securityOptions.MaxRequestsPerUserPerDay)
        {
            await RecordLimitAbuseAsync(
                tenantId,
                command.CustomerUserAccountId,
                "booking.daily_limit_exceeded",
                $$"""{"tenantId":"{{tenantId}}","current":{{counts.LastDay}},"max":{{securityOptions.MaxRequestsPerUserPerDay}}}""",
                now,
                cancellationToken);

            return CreateAppointmentRequestResult.LimitFailure(
                DailyLimitExceeded,
                securityOptions.MaxRequestsPerUserPerDay,
                counts.LastDay,
                windowHours: 24);
        }

        AppointmentRequest request = AppointmentRequest.Create(
            tenantId,
            command.CustomerUserAccountId,
            command.BranchId,
            command.StaffMemberId,
            command.ResourceId,
            command.RequestedStartUtc,
            command.RequestedEndUtc,
            now,
            responseBuffer);

        foreach (AppointmentRequestLineInput line in command.Lines)
        {
            request.AddLine(
                line.ServiceVariantId,
                line.ServiceNameSnapshot,
                line.DurationMinutes,
                line.PriceAmount,
                line.CurrencyCode);
        }

        dbContext.AppointmentRequests.Add(request);
        if (command.Idempotency is not null)
        {
            dbContext.IdempotencyRecords.Add(
                BookingIdempotencyRecord.Create(
                    tenantId,
                    command.CustomerUserAccountId,
                    CreateOperation,
                    command.Idempotency.KeyHash,
                    command.Idempotency.RequestHash,
                    request.Id,
                    relatedResourceId: null,
                    responseStatus: request.Status.ToString(),
                    affectedRequests: 0,
                    responseExpiresAtUtc: request.ExpiresAtUtc,
                    createdAtUtc: now));
        }

        try
        {
            await dbContext.SaveChangesAsync(cancellationToken);
            await transaction.CommitAsync(cancellationToken);
        }
        catch (DbUpdateException) when (command.Idempotency is not null)
        {
            await transaction.RollbackAsync(cancellationToken);
            DetachAddedEntities();

            CreateAppointmentRequestResult? replayedResult =
                await TryReplayCreateAsync(
                    tenantId,
                    command.CustomerUserAccountId,
                    command.Idempotency,
                    cancellationToken);

            if (replayedResult is not null)
            {
                return replayedResult;
            }

            throw;
        }

        return CreateAppointmentRequestResult.Success(
            request.Id,
            request.ExpiresAtUtc);
    }

    /// <summary>
    /// Ayni musterinin create akislarini (tum tenant'lar genelinde) transaction sonuna kadar
    /// siralar. Kilit transaction-scoped'dur; commit/rollback ile birakilir.
    /// </summary>
    private async Task AcquireCustomerBookingLockAsync(
        Guid customerUserAccountId,
        CancellationToken cancellationToken)
    {
        string lockKey = $"booking-customer-requests:{customerUserAccountId:D}";
        await dbContext.Database.ExecuteSqlInterpolatedAsync(
            $"SELECT pg_advisory_xact_lock(hashtextextended({lockKey}, 0))",
            cancellationToken);
    }

    /// <summary>
    /// TENANT QUERY FILTER BYPASS -- bilincli ve belgelenmis TEK istisna (API-14).
    /// </summary>
    /// <remarks>
    /// Kullanici basina abuse limitleri (eszamanli PendingApproval, son 24 saatteki talep
    /// sayisi) platform-global kullanici profiline aittir (docs/09: "Kullanici basina
    /// eszamanli acik talep limiti"); tenant basina sayilirsa ayni hesap her salonda ayri
    /// limit kullanir. Bu yuzden sayim <c>IgnoreQueryFilters</c> ile
    /// <c>CustomerUserAccountId</c> uzerinden yapilir.
    ///
    /// Sinirlar: yalnizca SAYI doner (satir, tenant id veya baska tenant verisi donmez),
    /// salt-okunurdur ve yalnizca create akisinda, kimligi dogrulanmis musterinin KENDI
    /// kimligiyle cagrilir. <c>(CustomerUserAccountId, TenantId, RequestedStartUtc)</c> index'i
    /// kullanilir.
    /// </remarks>
    private async Task<CustomerRequestCounts> CountCustomerRequestsAcrossTenantsAsync(
        Guid customerUserAccountId,
        DateTimeOffset dayWindowStartUtc,
        CancellationToken cancellationToken)
    {
        IQueryable<AppointmentRequest> ownRequests = dbContext.AppointmentRequests
            .IgnoreQueryFilters()
            .AsNoTracking()
            .Where(entity => entity.CustomerUserAccountId == customerUserAccountId);

        int pending = await ownRequests.CountAsync(
            entity => entity.Status == AppointmentRequestStatus.PendingApproval,
            cancellationToken);
        int lastDay = await ownRequests.CountAsync(
            entity => entity.CreatedAtUtc >= dayWindowStartUtc,
            cancellationToken);

        return new CustomerRequestCounts(pending, lastDay);
    }

    private async Task<CreateAppointmentRequestResult?> TryReplayCreateAsync(
        Guid tenantId,
        Guid customerUserAccountId,
        BookingIdempotencyContext? idempotency,
        CancellationToken cancellationToken)
    {
        if (idempotency is null)
        {
            return null;
        }

        BookingIdempotencyRecord? existingRecord = await dbContext.IdempotencyRecords
            .AsNoTracking()
            .SingleOrDefaultAsync(
                entity => entity.TenantId == tenantId
                    && entity.ActorUserAccountId == customerUserAccountId
                    && entity.Operation == CreateOperation
                    && entity.KeyHash == idempotency.KeyHash,
                cancellationToken);

        if (existingRecord is null)
        {
            return null;
        }

        if (existingRecord.RequestHash != idempotency.RequestHash
            || existingRecord.ResponseResourceId is null
            || existingRecord.ResponseExpiresAtUtc is null)
        {
            return CreateAppointmentRequestResult.Failure(IdempotencyKeyReused);
        }

        return CreateAppointmentRequestResult.Success(
            existingRecord.ResponseResourceId.Value,
            existingRecord.ResponseExpiresAtUtc.Value,
            existingRecord.ResponseStatus,
            isReplay: true);
    }

    private void DetachAddedEntities()
    {
        foreach (Microsoft.EntityFrameworkCore.ChangeTracking.EntityEntry entry in dbContext.ChangeTracker
            .Entries()
            .Where(entity => entity.State == EntityState.Added))
        {
            entry.State = EntityState.Detached;
        }
    }

    private Task RecordLimitAbuseAsync(
        Guid tenantId,
        Guid userAccountId,
        string eventType,
        string detailsJson,
        DateTimeOffset occurredAtUtc,
        CancellationToken cancellationToken)
    {
        return abuseEventRecorder.RecordAsync(
            new AbuseEventRecord(
                tenantId,
                userAccountId,
                eventType,
                AbuseEventSeverityLevel.Medium,
                detailsJson,
                occurredAtUtc),
            cancellationToken);
    }

    private readonly record struct CustomerRequestCounts(int Pending, int LastDay);
}
