using System.Globalization;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Options;
using Npgsql;
using RezSaaS.BuildingBlocks.Booking;
using RezSaaS.BuildingBlocks.Tenancy;
using RezSaaS.Modules.Admin.Infrastructure.Abuse;
using RezSaaS.Modules.Admin.Infrastructure.Auditing;
using RezSaaS.Modules.Admin.Infrastructure.Persistence;
using RezSaaS.Modules.Booking.Application;
using RezSaaS.Modules.Booking.Domain;
using RezSaaS.Modules.Booking.Infrastructure.Persistence;
using RezSaaS.Modules.Messaging.Infrastructure.Persistence;
using RezSaaS.Modules.Messaging.Infrastructure.Queue;

namespace RezSaaS.Phase1CoreIntegrationTests;

/// <summary>
/// Booking komut servisleri icin QA bulgularinin regresyon testleri:
/// API-14 / CUS-14 (kullanici limitleri tenant'lar arasi + yaris guvenli + limit bilgisi),
/// CUS-07 (baslamis randevu musteri iptali), RTA-01 / BIZ-14 (rebook zaman/sure),
/// RTA-16 (rebook idempotency), RTA-05 (gerekce dogrulama), BIZ-09 (onay aninda hedef kontrolu).
/// </summary>
public sealed class BookingCommandHardeningTests : IAsyncLifetime
{
    private readonly string databaseName = $"rezsaas_booking_cmd_tests_{Guid.NewGuid():N}";
    private readonly DateTimeOffset testTime = new(2026, 1, 1, 12, 0, 0, TimeSpan.Zero);

    public async Task InitializeAsync()
    {
        await using (NpgsqlConnection connection = new(GetAdminConnectionString()))
        {
            await connection.OpenAsync();
            await using NpgsqlCommand command = connection.CreateCommand();
            command.CommandText = $"CREATE DATABASE {QuoteIdentifier(databaseName)}";
            await command.ExecuteNonQueryAsync();
        }

        await using (AdminDbContext dbContext = new(CreateOptions<AdminDbContext>()))
        {
            await dbContext.Database.MigrateAsync();
        }

        await using (MessagingDbContext dbContext = new(CreateOptions<MessagingDbContext>()))
        {
            await dbContext.Database.MigrateAsync();
        }

        await using (BookingDbContext dbContext = new(CreateOptions<BookingDbContext>()))
        {
            await dbContext.Database.MigrateAsync();
        }
    }

    public async Task DisposeAsync()
    {
        await using NpgsqlConnection connection = new(GetAdminConnectionString());
        await connection.OpenAsync();

        await using (NpgsqlCommand terminate = connection.CreateCommand())
        {
            terminate.CommandText =
                "SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE datname = $1";
            terminate.Parameters.AddWithValue(databaseName);
            await terminate.ExecuteNonQueryAsync();
        }

        await using NpgsqlCommand drop = connection.CreateCommand();
        drop.CommandText = $"DROP DATABASE IF EXISTS {QuoteIdentifier(databaseName)}";
        await drop.ExecuteNonQueryAsync();
    }

    [Fact]
    public async Task PendingLimitIsCountedAcrossTenantsAndReportsLimitInfo()
    {
        Guid customerId = Guid.CreateVersion7();
        BookingSecurityOptions options = new()
        {
            MaxConcurrentPendingRequestsPerUser = 1,
            MaxRequestsPerUserPerDay = 20,
        };

        CreateAppointmentRequestResult first =
            await CreateRequestAsync(Guid.CreateVersion7(), customerId, options);
        CreateAppointmentRequestResult secondTenant =
            await CreateRequestAsync(Guid.CreateVersion7(), customerId, options);

        Assert.True(first.Succeeded);
        Assert.False(secondTenant.Succeeded);
        Assert.Equal("BOOKING_PENDING_LIMIT_EXCEEDED", secondTenant.ErrorCode);
        Assert.Equal(1, secondTenant.Limit);
        Assert.Equal(1, secondTenant.CurrentCount);
        Assert.Null(secondTenant.WindowHours);
        Assert.Equal(1, await CountRowsAsync("booking", "AppointmentRequests"));
    }

    [Fact]
    public async Task DailyLimitIsCountedAcrossTenantsAndReportsWindow()
    {
        Guid customerId = Guid.CreateVersion7();
        BookingSecurityOptions options = new()
        {
            MaxConcurrentPendingRequestsPerUser = 10,
            MaxRequestsPerUserPerDay = 1,
        };

        CreateAppointmentRequestResult first =
            await CreateRequestAsync(Guid.CreateVersion7(), customerId, options);
        CreateAppointmentRequestResult secondTenant =
            await CreateRequestAsync(Guid.CreateVersion7(), customerId, options);

        Assert.True(first.Succeeded);
        Assert.Equal("BOOKING_DAILY_LIMIT_EXCEEDED", secondTenant.ErrorCode);
        Assert.Equal(1, secondTenant.Limit);
        Assert.Equal(24, secondTenant.WindowHours);
    }

    [Fact]
    public async Task ParallelCreatesForSameUserCannotExceedPendingLimit()
    {
        Guid customerId = Guid.CreateVersion7();
        BookingSecurityOptions options = new()
        {
            MaxConcurrentPendingRequestsPerUser = 1,
            MaxRequestsPerUserPerDay = 20,
        };

        CreateAppointmentRequestResult[] results = await Task.WhenAll(
            Enumerable.Range(0, 4)
                .Select(_ => CreateRequestAsync(Guid.CreateVersion7(), customerId, options)));

        Assert.Equal(1, results.Count(result => result.Succeeded));
        Assert.All(
            results.Where(result => !result.Succeeded),
            result => Assert.Equal("BOOKING_PENDING_LIMIT_EXCEEDED", result.ErrorCode));
        Assert.Equal(1, await CountRowsAsync("booking", "AppointmentRequests"));
    }

    [Fact]
    public async Task ParallelDoubleSubmitWithSameKeyAtLimitMinusOneReplaysWithoutLimitAbuse()
    {
        Guid tenantId = Guid.CreateVersion7();
        Guid customerId = Guid.CreateVersion7();
        BookingSecurityOptions options = new()
        {
            MaxConcurrentPendingRequestsPerUser = 2,
            MaxRequestsPerUserPerDay = 20,
        };
        BookingIdempotencyContext idempotency = new("double-submit-key-hash", "double-submit-request-hash");

        CreateAppointmentRequestResult existing = await CreateRequestAsync(tenantId, customerId, options);
        Assert.True(existing.Succeeded);

        CreateAppointmentRequestResult[] results = await Task.WhenAll(
            Enumerable.Range(0, 2)
                .Select(_ => CreateRequestAsync(tenantId, customerId, options, idempotency)));

        Assert.All(results, result => Assert.True(result.Succeeded, result.ErrorCode));
        Assert.Equal(results[0].AppointmentRequestId, results[1].AppointmentRequestId);
        Assert.Equal(2, await CountRowsAsync("booking", "AppointmentRequests"));
        Assert.Equal(0, await CountRowsAsync("admin", "AbuseEvents"));
    }

    [Fact]
    public async Task CustomerCannotCancelStartedAppointmentEvenWithZeroCutoff()
    {
        Guid tenantId = Guid.CreateVersion7();
        Guid customerId = Guid.CreateVersion7();
        Appointment appointment =
            await SeedConfirmedAppointmentAsync(tenantId, customerId, testTime.AddHours(-1));
        TenantContextAccessor accessor = new() { TenantId = tenantId };
        await using BookingDbContext dbContext = new(CreateOptions<BookingDbContext>(), accessor);
        await using AdminDbContext adminDbContext = new(CreateOptions<AdminDbContext>());
        CancelAppointmentByCustomerService service = new(
            dbContext,
            new AdminAuditLogRecorder(adminDbContext),
            new FixedCancellationPolicyLookup(0),
            accessor,
            new FixedTimeProvider(testTime));

        CustomerAppointmentCancellationResult result =
            await service.CancelAsync(appointment.Id, customerId);

        Assert.False(result.Succeeded);
        Assert.Equal("APPOINTMENT_ALREADY_STARTED", result.ErrorCode);
        Assert.Equal(AppointmentStatus.Confirmed, await ReadStatusAsync(tenantId, appointment.Id));
    }

    [Fact]
    public async Task RebookRejectsPastStartAndDurationMismatch()
    {
        Guid tenantId = Guid.CreateVersion7();
        Appointment appointment =
            await SeedConfirmedAppointmentAsync(tenantId, Guid.CreateVersion7(), testTime.AddDays(1));
        await using OperationScope scope = CreateOperationScope(tenantId);

        AppointmentOperationResult past = await scope.Service.RebookAsync(
            appointment.Id,
            Guid.CreateVersion7(),
            testTime.AddDays(-30),
            endUtc: null,
            staffMemberId: null,
            resourceId: null,
            "Musteri istegi");
        AppointmentOperationResult mismatch = await scope.Service.RebookAsync(
            appointment.Id,
            Guid.CreateVersion7(),
            testTime.AddDays(2),
            testTime.AddDays(2).AddMinutes(45),
            staffMemberId: null,
            resourceId: null,
            "Musteri istegi");

        Assert.Equal("APPOINTMENT_REBOOK_IN_PAST", past.ErrorCode);
        Assert.Equal("APPOINTMENT_REBOOK_DURATION_MISMATCH", mismatch.ErrorCode);
        Assert.Equal(AppointmentStatus.Confirmed, await ReadStatusAsync(tenantId, appointment.Id));
    }

    [Fact]
    public async Task RebookDerivesEndAndOnlyReplaysMatchingIdempotencyMaterial()
    {
        Guid tenantId = Guid.CreateVersion7();
        Guid actorId = Guid.CreateVersion7();
        Appointment appointment =
            await SeedConfirmedAppointmentAsync(tenantId, Guid.CreateVersion7(), testTime.AddDays(1));
        BookingIdempotencyContext firstKey = new("key-hash-1", "request-hash-1");
        DateTimeOffset newStart = testTime.AddDays(3);

        AppointmentOperationResult first;
        await using (OperationScope scope = CreateOperationScope(tenantId))
        {
            first = await scope.Service.RebookAsync(
                appointment.Id, actorId, newStart, null, null, null, "Musteri istegi", firstKey);
        }

        AppointmentOperationResult replay;
        AppointmentOperationResult differentBody;
        await using (OperationScope scope = CreateOperationScope(tenantId))
        {
            replay = await scope.Service.RebookAsync(
                appointment.Id, actorId, newStart, null, null, null, "Musteri istegi", firstKey);
            differentBody = await scope.Service.RebookAsync(
                appointment.Id,
                actorId,
                testTime.AddDays(4),
                null,
                null,
                null,
                "Ikinci deneme",
                new BookingIdempotencyContext("key-hash-2", "request-hash-2"));
        }

        Assert.True(first.Succeeded);
        Assert.True(replay.Succeeded);
        Assert.Equal(first.RelatedAppointmentId, replay.RelatedAppointmentId);
        Assert.False(differentBody.Succeeded);
        Assert.Equal("APPOINTMENT_ALREADY_CLOSED", differentBody.ErrorCode);

        TenantContextAccessor accessor = new() { TenantId = tenantId };
        await using BookingDbContext dbContext = new(CreateOptions<BookingDbContext>(), accessor);
        Appointment rebooked = await dbContext.Appointments
            .AsNoTracking()
            .SingleAsync(entity => entity.Id == first.RelatedAppointmentId);
        Assert.Equal(newStart, rebooked.StartUtc);
        Assert.Equal(newStart.AddMinutes(60), rebooked.EndUtc);
    }

    [Theory]
    [InlineData("")]
    [InlineData("  ")]
    [InlineData("ab")]
    [InlineData(null)]
    public async Task CancelAndNoShowRejectInvalidReasonWithoutThrowing(string? reason)
    {
        Guid tenantId = Guid.CreateVersion7();
        Appointment appointment =
            await SeedConfirmedAppointmentAsync(tenantId, Guid.CreateVersion7(), testTime.AddDays(1));
        await using OperationScope scope = CreateOperationScope(tenantId);

        AppointmentOperationResult cancel =
            await scope.Service.CancelAsync(appointment.Id, Guid.CreateVersion7(), reason!);
        AppointmentOperationResult noShow =
            await scope.Service.MarkNoShowAsync(appointment.Id, Guid.CreateVersion7(), reason!);
        AppointmentOperationResult rebook = await scope.Service.RebookAsync(
            appointment.Id, Guid.CreateVersion7(), testTime.AddDays(2), null, null, null, reason!);

        Assert.Equal("APPOINTMENT_INVALID_REASON", cancel.ErrorCode);
        Assert.Equal("APPOINTMENT_INVALID_REASON", noShow.ErrorCode);
        Assert.Equal("APPOINTMENT_INVALID_REASON", rebook.ErrorCode);
    }

    [Fact]
    public async Task CancelRejectsOverlongReason()
    {
        Guid tenantId = Guid.CreateVersion7();
        Appointment appointment =
            await SeedConfirmedAppointmentAsync(tenantId, Guid.CreateVersion7(), testTime.AddDays(1));
        await using OperationScope scope = CreateOperationScope(tenantId);

        AppointmentOperationResult result = await scope.Service.CancelAsync(
            appointment.Id,
            Guid.CreateVersion7(),
            new string('x', BusinessAppointmentOperationService.MaxReasonLength + 1));

        Assert.Equal("APPOINTMENT_INVALID_REASON", result.ErrorCode);
        Assert.Equal(AppointmentStatus.Confirmed, await ReadStatusAsync(tenantId, appointment.Id));
    }

    [Fact]
    public async Task ApproveFailsWhenTargetGuardReportsUnavailable()
    {
        Guid tenantId = Guid.CreateVersion7();
        TenantContextAccessor accessor = new() { TenantId = tenantId };
        AppointmentRequest request = AppointmentRequest.Create(
            tenantId,
            Guid.CreateVersion7(),
            Guid.CreateVersion7(),
            Guid.CreateVersion7(),
            Guid.CreateVersion7(),
            testTime.AddDays(1),
            testTime.AddDays(1).AddHours(1),
            testTime,
            TimeSpan.FromHours(2));
        request.AddLine(Guid.CreateVersion7(), "Saç Kesimi", 60, 500, "TRY");

        await using BookingDbContext dbContext = new(CreateOptions<BookingDbContext>(), accessor);
        dbContext.AppointmentRequests.Add(request);
        await dbContext.SaveChangesAsync();
        await using AdminDbContext adminDbContext = new(CreateOptions<AdminDbContext>());
        await using MessagingDbContext messagingDbContext =
            new(CreateOptions<MessagingDbContext>(), accessor);
        RecordingTargetGuard guard = new(isAvailable: false);
        ApproveAppointmentRequestService service = new(
            dbContext,
            new AdminAuditLogRecorder(adminDbContext),
            new TransactionalMessageOutbox(messagingDbContext),
            accessor,
            new FixedTimeProvider(testTime),
            [guard]);

        AppointmentRequestDecisionResult result =
            await service.ApproveAsync(request.Id, Guid.CreateVersion7());

        Assert.False(result.Succeeded);
        Assert.Equal("APPOINTMENT_TARGET_UNAVAILABLE", result.ErrorCode);
        Assert.Equal(tenantId, guard.LastTenantId);
        Assert.Equal(request.StaffMemberId, guard.LastStaffMemberId);
        Assert.Equal(0, await CountRowsAsync("booking", "Appointments"));
        Assert.Equal(1, await CountRowsAsync("booking", "AppointmentRequests"));

        await using BookingDbContext verifyContext = new(CreateOptions<BookingDbContext>(), accessor);
        Assert.Equal(
            AppointmentRequestStatus.PendingApproval,
            (await verifyContext.AppointmentRequests.AsNoTracking().SingleAsync()).Status);
    }

    private async Task<CreateAppointmentRequestResult> CreateRequestAsync(
        Guid tenantId,
        Guid customerId,
        BookingSecurityOptions options,
        BookingIdempotencyContext? idempotency = null)
    {
        TenantContextAccessor accessor = new() { TenantId = tenantId };
        await using BookingDbContext dbContext = new(CreateOptions<BookingDbContext>(), accessor);
        await using AdminDbContext adminDbContext = new(CreateOptions<AdminDbContext>());
        CreateAppointmentRequestService service = new(
            dbContext,
            new AdminAbuseEventRecorder(adminDbContext),
            new AdminUserBookingRestrictionEvaluator(adminDbContext),
            Options.Create(options),
            accessor,
            new FixedTimeProvider(testTime));

        return await service.CreateAsync(
            new CreateAppointmentRequestCommand(
                customerId,
                Guid.CreateVersion7(),
                Guid.CreateVersion7(),
                Guid.CreateVersion7(),
                testTime.AddDays(1),
                testTime.AddDays(1).AddHours(1),
                [new AppointmentRequestLineInput(Guid.CreateVersion7(), "Haircut", 60, 500, "TRY")],
                Idempotency: idempotency));
    }

    private OperationScope CreateOperationScope(Guid tenantId)
    {
        TenantContextAccessor accessor = new() { TenantId = tenantId };
        BookingDbContext bookingDbContext = new(CreateOptions<BookingDbContext>(), accessor);
        AdminDbContext adminDbContext = new(CreateOptions<AdminDbContext>());
        MessagingDbContext messagingDbContext = new(CreateOptions<MessagingDbContext>(), accessor);

        return new OperationScope(
            new BusinessAppointmentOperationService(
                bookingDbContext,
                new AdminAuditLogRecorder(adminDbContext),
                new TransactionalMessageOutbox(messagingDbContext),
                accessor,
                new FixedTimeProvider(testTime)),
            bookingDbContext,
            adminDbContext,
            messagingDbContext);
    }

    private async Task<Appointment> SeedConfirmedAppointmentAsync(
        Guid tenantId,
        Guid customerId,
        DateTimeOffset startUtc)
    {
        Appointment appointment = Appointment.CreateConfirmed(
            tenantId,
            appointmentRequestId: null,
            customerId,
            Guid.CreateVersion7(),
            Guid.CreateVersion7(),
            Guid.CreateVersion7(),
            startUtc,
            startUtc.AddMinutes(60),
            testTime.AddDays(-10));
        appointment.AddLine(Guid.CreateVersion7(), "Saç Kesimi", 60, 500, "TRY");

        TenantContextAccessor accessor = new() { TenantId = tenantId };
        await using BookingDbContext dbContext = new(CreateOptions<BookingDbContext>(), accessor);
        dbContext.Appointments.Add(appointment);
        await dbContext.SaveChangesAsync();

        return appointment;
    }

    private async Task<AppointmentStatus> ReadStatusAsync(Guid tenantId, Guid appointmentId)
    {
        TenantContextAccessor accessor = new() { TenantId = tenantId };
        await using BookingDbContext dbContext = new(CreateOptions<BookingDbContext>(), accessor);

        return await dbContext.Appointments
            .AsNoTracking()
            .Where(entity => entity.Id == appointmentId)
            .Select(entity => entity.Status)
            .SingleAsync();
    }

    private async Task<int> CountRowsAsync(string schema, string table)
    {
        await using NpgsqlConnection connection = new(CreateDatabaseConnectionString());
        await connection.OpenAsync();
        await using NpgsqlCommand command = connection.CreateCommand();
        command.CommandText = $"SELECT COUNT(*) FROM {QuoteIdentifier(schema)}.{QuoteIdentifier(table)}";

        return Convert.ToInt32(await command.ExecuteScalarAsync(), CultureInfo.InvariantCulture);
    }

    private DbContextOptions<TContext> CreateOptions<TContext>()
        where TContext : DbContext
    {
        return new DbContextOptionsBuilder<TContext>()
            .UseNpgsql(CreateDatabaseConnectionString())
            .Options;
    }

    private string CreateDatabaseConnectionString()
    {
        return new NpgsqlConnectionStringBuilder(GetAdminConnectionString())
        {
            Database = databaseName,
        }.ConnectionString;
    }

    private static string GetAdminConnectionString()
    {
        string? fromEnvironment =
            Environment.GetEnvironmentVariable("REZSAAS_TEST_POSTGRES_CONNECTION_STRING");

        if (!string.IsNullOrWhiteSpace(fromEnvironment))
        {
            return fromEnvironment;
        }

        string environmentPath = FindEnvironmentPath()
            ?? throw new InvalidOperationException(
                "Integration tests require either 'REZSAAS_TEST_POSTGRES_CONNECTION_STRING' "
                + "or a local '.env' file at the repository root.");
        Dictionary<string, string> values = new(StringComparer.OrdinalIgnoreCase);

        foreach (string rawLine in File.ReadAllLines(environmentPath))
        {
            string line = rawLine.Trim();

            if (line.Length == 0 || line.StartsWith('#'))
            {
                continue;
            }

            string[] parts = line.Split('=', 2);

            if (parts.Length == 2)
            {
                values[parts[0].Trim()] = parts[1].Trim().Trim('"', '\'');
            }
        }

        return new NpgsqlConnectionStringBuilder
        {
            Host = values["REZSAAS_POSTGRES_HOST"],
            Port = int.Parse(values["REZSAAS_POSTGRES_PORT"], CultureInfo.InvariantCulture),
            Database = "postgres",
            Username = values["REZSAAS_POSTGRES_USER"],
            Password = values["REZSAAS_POSTGRES_PASSWORD"],
        }.ConnectionString;
    }

    private static string? FindEnvironmentPath()
    {
        DirectoryInfo? directory = new(Directory.GetCurrentDirectory());

        while (directory is not null)
        {
            string candidate = Path.Combine(directory.FullName, ".env");

            if (File.Exists(candidate))
            {
                return candidate;
            }

            directory = directory.Parent;
        }

        return null;
    }

    private static string QuoteIdentifier(string identifier)
    {
        using NpgsqlCommandBuilder builder = new();
        return builder.QuoteIdentifier(identifier);
    }

    private sealed class OperationScope(
        BusinessAppointmentOperationService service,
        params IAsyncDisposable[] disposables) : IAsyncDisposable
    {
        public BusinessAppointmentOperationService Service { get; } = service;

        public async ValueTask DisposeAsync()
        {
            foreach (IAsyncDisposable disposable in disposables)
            {
                await disposable.DisposeAsync();
            }
        }
    }

    private sealed class RecordingTargetGuard(bool isAvailable) : IBookingTargetAvailabilityGuard
    {
        public Guid? LastTenantId { get; private set; }

        public Guid? LastStaffMemberId { get; private set; }

        public Task<bool> IsTargetAvailableAsync(
            Guid tenantId,
            Guid branchId,
            Guid staffMemberId,
            Guid resourceId,
            DateTimeOffset startUtc,
            DateTimeOffset endUtc,
            CancellationToken cancellationToken = default)
        {
            LastTenantId = tenantId;
            LastStaffMemberId = staffMemberId;

            return Task.FromResult(isAvailable);
        }
    }

    private sealed class FixedCancellationPolicyLookup(int cutoffHours) : IBusinessCancellationPolicyLookup
    {
        public Task<BusinessCancellationPolicy?> GetAsync(
            Guid tenantId,
            CancellationToken cancellationToken = default)
        {
            return Task.FromResult<BusinessCancellationPolicy?>(new BusinessCancellationPolicy(cutoffHours));
        }
    }

    private sealed class FixedTimeProvider(DateTimeOffset utcNow) : TimeProvider
    {
        public override DateTimeOffset GetUtcNow()
        {
            return utcNow;
        }
    }
}
