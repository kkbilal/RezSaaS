using System.Globalization;
using Microsoft.EntityFrameworkCore;
using Npgsql;
using RezSaaS.Modules.TenantManagement.Application;
using RezSaaS.Modules.TenantManagement.Domain;
using RezSaaS.Modules.TenantManagement.Infrastructure.Persistence;

namespace RezSaaS.TenantManagementIntegrationTests;

public sealed class TenantManagementPersistenceTests : IAsyncLifetime
{
    private readonly string databaseName = $"rezsaas_tenant_tests_{Guid.NewGuid():N}";
    private readonly DateTimeOffset testTime =
        new(2026, 1, 1, 12, 0, 0, TimeSpan.Zero);

    private string DatabaseConnectionString => CreateDatabaseConnectionString();

    public async Task InitializeAsync()
    {
        await CreateDatabaseAsync();

        await using TenantManagementDbContext dbContext = CreateDbContext();
        await dbContext.Database.MigrateAsync();
    }

    public async Task DisposeAsync()
    {
        await DropDatabaseAsync();
    }

    [Fact]
    public async Task MigrationDoesNotProvisionTenantData()
    {
        await using TenantManagementDbContext dbContext = CreateDbContext();

        Assert.Equal(0, await dbContext.Tenants.CountAsync());
        Assert.Equal(0, await dbContext.Memberships.CountAsync());
        Assert.Equal(0, await dbContext.AuditLogEntries.CountAsync());
    }

    [Fact]
    public async Task TenantMembershipAndAuditEntryCanBePersisted()
    {
        Tenant tenant = Tenant.Create(
            slug: $"salon-{Guid.NewGuid():N}"[..16],
            displayName: "Salon Demo",
            createdAtUtc: testTime);
        Guid userAccountId = Guid.CreateVersion7();
        tenant.AddMembership(userAccountId, TenantMembershipRole.BusinessOwner, testTime);
        TenantAuditLogEntry auditLogEntry = TenantAuditLogEntry.Create(
            tenant.Id,
            userAccountId,
            "TenantCreated",
            """{"source":"integration-test"}""",
            testTime);

        await using TenantManagementDbContext dbContext = CreateDbContext();
        dbContext.Tenants.Add(tenant);
        dbContext.AuditLogEntries.Add(auditLogEntry);
        await dbContext.SaveChangesAsync();

        Assert.Equal(1, await dbContext.Tenants.CountAsync());
        Assert.Equal(1, await dbContext.Memberships.CountAsync());
        Assert.Equal(1, await dbContext.AuditLogEntries.CountAsync());
    }

    [Fact]
    public async Task CreateTenantWithOwnerServiceProvisionsOwnerMembershipAndAudit()
    {
        await using TenantManagementDbContext dbContext = CreateDbContext();
        CreateTenantWithOwnerService service = new(
            dbContext,
            new FixedTimeProvider(testTime));
        Guid actorUserAccountId = Guid.CreateVersion7();
        Guid ownerUserAccountId = Guid.CreateVersion7();
        string slug = $"salon-{Guid.NewGuid():N}"[..16];

        CreateTenantWithOwnerResult result =
            await service.CreateAsync(
                new CreateTenantWithOwnerCommand(
                    actorUserAccountId,
                    slug,
                    "Salon Demo",
                    ownerUserAccountId));

        Assert.True(result.Succeeded);
        Assert.NotNull(result.TenantId);
        Assert.Equal(1, await dbContext.Tenants.CountAsync());
        Assert.Equal(1, await dbContext.Memberships.CountAsync());
        Assert.Equal(1, await dbContext.AuditLogEntries.CountAsync());

        TenantMembership membership = await dbContext.Memberships.SingleAsync();
        Assert.Equal(result.TenantId, membership.TenantId);
        Assert.Equal(ownerUserAccountId, membership.UserAccountId);
        Assert.Equal(TenantMembershipRole.BusinessOwner, membership.Role);

        CreateTenantWithOwnerResult duplicateResult =
            await service.CreateAsync(
                new CreateTenantWithOwnerCommand(
                    actorUserAccountId,
                    slug.ToUpperInvariant(),
                    "Salon Demo Copy",
                    Guid.CreateVersion7()));

        Assert.False(duplicateResult.Succeeded);
        Assert.Equal("TENANT_SLUG_ALREADY_EXISTS", duplicateResult.ErrorCode);
    }

    [Fact]
    public async Task TenantMembershipServicesManageStatusAndProtectLastOwner()
    {
        await using TenantManagementDbContext dbContext = CreateDbContext();
        Guid actorUserAccountId = Guid.CreateVersion7();
        Guid firstOwnerUserAccountId = Guid.CreateVersion7();
        Guid secondOwnerUserAccountId = Guid.CreateVersion7();
        Guid staffUserAccountId = Guid.CreateVersion7();
        CreateTenantWithOwnerService createTenantService = new(
            dbContext,
            new FixedTimeProvider(testTime));
        AddTenantMembershipService addMembershipService = new(
            dbContext,
            new FixedTimeProvider(testTime));
        ChangeTenantMembershipStatusService changeMembershipStatusService = new(
            dbContext,
            new FixedTimeProvider(testTime));
        CreateTenantWithOwnerResult tenantResult =
            await createTenantService.CreateAsync(
                new CreateTenantWithOwnerCommand(
                    actorUserAccountId,
                    $"salon-{Guid.NewGuid():N}"[..16],
                    "Salon Demo",
                    firstOwnerUserAccountId));
        Guid tenantId = tenantResult.TenantId!.Value;

        TenantMembershipCommandResult staffMembershipResult =
            await addMembershipService.AddAsync(
                new AddTenantMembershipCommand(
                    tenantId,
                    actorUserAccountId,
                    staffUserAccountId,
                    TenantMembershipRole.BusinessOwner,
                    BranchId: null));

        Assert.True(staffMembershipResult.Succeeded, staffMembershipResult.ErrorCode);

        TenantMembershipCommandResult suspendedStaffResult =
            await changeMembershipStatusService.SuspendAsync(
                new ChangeTenantMembershipStatusCommand(
                    tenantId,
                    staffMembershipResult.MembershipId!.Value,
                    actorUserAccountId));

        Assert.True(suspendedStaffResult.Succeeded);

        Guid firstOwnerMembershipId = await dbContext.Memberships
            .Where(entity => entity.TenantId == tenantId
                && entity.UserAccountId == firstOwnerUserAccountId)
            .Select(entity => entity.Id)
            .SingleAsync();
        TenantMembershipCommandResult lastOwnerRevokeResult =
            await changeMembershipStatusService.RevokeAsync(
                new ChangeTenantMembershipStatusCommand(
                    tenantId,
                    firstOwnerMembershipId,
                    actorUserAccountId));

        Assert.False(lastOwnerRevokeResult.Succeeded);
        Assert.Equal("TENANT_LAST_OWNER_REQUIRED", lastOwnerRevokeResult.ErrorCode);

        TenantMembershipCommandResult secondOwnerResult =
            await addMembershipService.AddAsync(
                new AddTenantMembershipCommand(
                    tenantId,
                    actorUserAccountId,
                    secondOwnerUserAccountId,
                    TenantMembershipRole.BusinessOwner,
                    BranchId: null));
        TenantMembershipCommandResult firstOwnerRevokeResult =
            await changeMembershipStatusService.RevokeAsync(
                new ChangeTenantMembershipStatusCommand(
                    tenantId,
                    firstOwnerMembershipId,
                    actorUserAccountId));

        Assert.True(secondOwnerResult.Succeeded);
        Assert.True(firstOwnerRevokeResult.Succeeded);

        TenantMembership firstOwnerMembership =
            await dbContext.Memberships.SingleAsync(entity => entity.Id == firstOwnerMembershipId);
        TenantMembership staffMembership =
            await dbContext.Memberships.SingleAsync(entity => entity.Id == staffMembershipResult.MembershipId);
        Assert.Equal(TenantMembershipStatus.Revoked, firstOwnerMembership.Status);
        Assert.Equal(TenantMembershipStatus.Suspended, staffMembership.Status);
        Assert.Equal(5, await dbContext.AuditLogEntries.CountAsync());
    }

    [Fact]
    public async Task RevokedMembershipCannotBeSuspendedAgain()
    {
        await using TenantManagementDbContext dbContext = CreateDbContext();
        Guid actorUserAccountId = Guid.CreateVersion7();
        Guid ownerUserAccountId = Guid.CreateVersion7();
        Guid staffUserAccountId = Guid.CreateVersion7();
        CreateTenantWithOwnerService createTenantService = new(
            dbContext,
            new FixedTimeProvider(testTime));
        AddTenantMembershipService addMembershipService = new(
            dbContext,
            new FixedTimeProvider(testTime));
        ChangeTenantMembershipStatusService changeMembershipStatusService = new(
            dbContext,
            new FixedTimeProvider(testTime));
        CreateTenantWithOwnerResult tenantResult =
            await createTenantService.CreateAsync(
                new CreateTenantWithOwnerCommand(
                    actorUserAccountId,
                    $"salon-{Guid.NewGuid():N}"[..16],
                    "Salon Demo",
                    ownerUserAccountId));
        Guid tenantId = tenantResult.TenantId!.Value;
        TenantMembershipCommandResult staffMembershipResult =
            await addMembershipService.AddAsync(
                new AddTenantMembershipCommand(
                    tenantId,
                    actorUserAccountId,
                    staffUserAccountId,
                    TenantMembershipRole.BusinessOwner,
                    BranchId: null));

        TenantMembershipCommandResult revokeResult =
            await changeMembershipStatusService.RevokeAsync(
                new ChangeTenantMembershipStatusCommand(
                    tenantId,
                    staffMembershipResult.MembershipId!.Value,
                    actorUserAccountId));
        TenantMembershipCommandResult suspendRevokedResult =
            await changeMembershipStatusService.SuspendAsync(
                new ChangeTenantMembershipStatusCommand(
                    tenantId,
                    staffMembershipResult.MembershipId.Value,
                    actorUserAccountId));

        Assert.True(revokeResult.Succeeded);
        Assert.False(suspendRevokedResult.Succeeded);
        Assert.Equal("TENANT_MEMBERSHIP_REVOKED", suspendRevokedResult.ErrorCode);

        TenantMembership staffMembership =
            await dbContext.Memberships.SingleAsync(entity => entity.Id == staffMembershipResult.MembershipId);
        Assert.Equal(TenantMembershipStatus.Revoked, staffMembership.Status);
        Assert.Equal(3, await dbContext.AuditLogEntries.CountAsync());
    }

    [Fact]
    public void RevokedMembershipIsTerminalInDomain()
    {
        TenantMembership membership = TenantMembership.Create(
            Guid.CreateVersion7(),
            Guid.CreateVersion7(),
            TenantMembershipRole.Staff,
            testTime,
            Guid.CreateVersion7());

        membership.Revoke();

        Assert.Throws<InvalidOperationException>(membership.Suspend);
    }

    [Fact]
    public async Task TenantLifecycleServiceSuspendsAndClosesIdempotently()
    {
        await using TenantManagementDbContext dbContext = CreateDbContext();
        Guid actorUserAccountId = Guid.CreateVersion7();
        Guid ownerUserAccountId = Guid.CreateVersion7();
        CreateTenantWithOwnerService createTenantService = new(
            dbContext,
            new FixedTimeProvider(testTime));
        ChangeTenantLifecycleService lifecycleService = new(
            dbContext,
            new FixedTimeProvider(testTime));
        TenantLifecycleQueryService lifecycleQueryService = new(dbContext);
        TenantBookingAuthorizationService authorizationService = new(dbContext);
        CreateTenantWithOwnerResult tenantResult =
            await createTenantService.CreateAsync(
                new CreateTenantWithOwnerCommand(
                    actorUserAccountId,
                    $"salon-{Guid.NewGuid():N}"[..16],
                    "Salon Demo",
                    ownerUserAccountId));
        Guid tenantId = tenantResult.TenantId!.Value;
        ChangeTenantLifecycleCommand suspendCommand = new(
            tenantId,
            actorUserAccountId,
            "Operational investigation");
        ChangeTenantLifecycleCommand closeCommand = new(
            tenantId,
            actorUserAccountId,
            "Tenant closure approved");

        Assert.True(await lifecycleQueryService.IsActiveAsync(tenantId));
        Assert.True(await authorizationService.HasAppointmentRequestManagementMembershipAsync(
            tenantId,
            ownerUserAccountId));

        TenantLifecycleCommandResult suspendResult =
            await lifecycleService.SuspendAsync(suspendCommand);
        TenantLifecycleCommandResult duplicateSuspendResult =
            await lifecycleService.SuspendAsync(suspendCommand);
        Assert.False(await lifecycleQueryService.IsActiveAsync(tenantId));
        Assert.False(await authorizationService.HasAppointmentRequestManagementMembershipAsync(
            tenantId,
            ownerUserAccountId));

        ChangeTenantLifecycleCommand reactivateCommand = new(
            tenantId,
            actorUserAccountId,
            "Investigation completed");
        TenantLifecycleCommandResult reactivateResult =
            await lifecycleService.ReactivateAsync(reactivateCommand);
        TenantLifecycleCommandResult duplicateReactivateResult =
            await lifecycleService.ReactivateAsync(reactivateCommand);
        Assert.True(await lifecycleQueryService.IsActiveAsync(tenantId));
        Assert.True(await authorizationService.HasAppointmentRequestManagementMembershipAsync(
            tenantId,
            ownerUserAccountId));

        TenantLifecycleCommandResult closeResult =
            await lifecycleService.CloseAsync(closeCommand);
        TenantLifecycleCommandResult duplicateCloseResult =
            await lifecycleService.CloseAsync(closeCommand);
        TenantLifecycleCommandResult suspendClosedResult =
            await lifecycleService.SuspendAsync(suspendCommand);
        TenantLifecycleCommandResult reactivateClosedResult =
            await lifecycleService.ReactivateAsync(reactivateCommand);

        Assert.True(suspendResult.Succeeded);
        Assert.True(duplicateSuspendResult.Succeeded);
        Assert.True(reactivateResult.Succeeded);
        Assert.True(duplicateReactivateResult.Succeeded);
        Assert.True(closeResult.Succeeded);
        Assert.True(duplicateCloseResult.Succeeded);
        Assert.False(suspendClosedResult.Succeeded);
        Assert.Equal("TENANT_CLOSED", suspendClosedResult.ErrorCode);
        Assert.False(reactivateClosedResult.Succeeded);
        Assert.Equal("TENANT_CLOSED", reactivateClosedResult.ErrorCode);

        Tenant tenant = await dbContext.Tenants.SingleAsync(entity => entity.Id == tenantId);
        Assert.Equal(TenantStatus.Closed, tenant.Status);
        Assert.Null(tenant.SuspendedAtUtc);
        Assert.Equal(testTime, tenant.ClosedAtUtc);
        Assert.Equal(4, await dbContext.AuditLogEntries.CountAsync());
        Assert.Equal(
            1,
            await dbContext.AuditLogEntries.CountAsync(entity => entity.Action == "TenantSuspended"));
        Assert.Equal(
            1,
            await dbContext.AuditLogEntries.CountAsync(entity => entity.Action == "TenantReactivated"));
        Assert.Equal(
            1,
            await dbContext.AuditLogEntries.CountAsync(entity => entity.Action == "TenantClosed"));
        Assert.DoesNotContain(tenantId, await lifecycleQueryService.GetActiveTenantIdsAsync());
        Assert.False(await lifecycleQueryService.IsActiveAsync(tenantId));
        Assert.False(await authorizationService.HasAppointmentRequestManagementMembershipAsync(
            tenantId,
            ownerUserAccountId));
    }

    [Fact]
    public async Task TenantLifecycleRowLockPreventsClosedTenantFromReturningToSuspended()
    {
        Guid actorUserAccountId = Guid.CreateVersion7();
        Guid tenantId;

        await using (TenantManagementDbContext createContext = CreateDbContext())
        {
            CreateTenantWithOwnerService createTenantService = new(
                createContext,
                new FixedTimeProvider(testTime));
            CreateTenantWithOwnerResult tenantResult =
                await createTenantService.CreateAsync(
                    new CreateTenantWithOwnerCommand(
                        actorUserAccountId,
                        $"salon-{Guid.NewGuid():N}"[..16],
                        "Salon Demo",
                        Guid.CreateVersion7()));
            tenantId = tenantResult.TenantId!.Value;
        }

        await using TenantManagementDbContext suspendContext = CreateDbContext();
        await using TenantManagementDbContext closeContext = CreateDbContext();
        ChangeTenantLifecycleService suspendService = new(
            suspendContext,
            new FixedTimeProvider(testTime));
        ChangeTenantLifecycleService closeService = new(
            closeContext,
            new FixedTimeProvider(testTime.AddMinutes(1)));
        ChangeTenantLifecycleCommand suspendCommand = new(
            tenantId,
            actorUserAccountId,
            "Concurrent suspension");
        ChangeTenantLifecycleCommand closeCommand = new(
            tenantId,
            actorUserAccountId,
            "Concurrent closure");

        Task<TenantLifecycleCommandResult> suspendTask =
            suspendService.SuspendAsync(suspendCommand);
        Task<TenantLifecycleCommandResult> closeTask =
            closeService.CloseAsync(closeCommand);
        await Task.WhenAll(suspendTask, closeTask);
        TenantLifecycleCommandResult suspendResult = await suspendTask;
        TenantLifecycleCommandResult closeResult = await closeTask;

        Assert.True(closeResult.Succeeded);
        Assert.True(
            suspendResult.Succeeded
            || suspendResult.ErrorCode == "TENANT_CLOSED");

        await using TenantManagementDbContext assertContext = CreateDbContext();
        Tenant tenant = await assertContext.Tenants
            .AsNoTracking()
            .SingleAsync(entity => entity.Id == tenantId);
        Assert.Equal(TenantStatus.Closed, tenant.Status);
        Assert.Equal(
            1,
            await assertContext.AuditLogEntries.CountAsync(entity =>
                entity.TenantId == tenantId
                && entity.Action == "TenantClosed"));
    }

    [Fact]
    public void ClosedTenantIsTerminalInDomain()
    {
        Tenant tenant = Tenant.Create(
            $"salon-{Guid.NewGuid():N}"[..16],
            "Salon Demo",
            testTime);

        tenant.Suspend(testTime);
        tenant.Close(testTime.AddMinutes(1));
        tenant.Close(testTime.AddMinutes(2));

        Assert.Equal(TenantStatus.Closed, tenant.Status);
        Assert.Equal(testTime.AddMinutes(1), tenant.ClosedAtUtc);
        Assert.Throws<InvalidOperationException>(() => tenant.Suspend(testTime.AddMinutes(3)));
        Assert.Throws<InvalidOperationException>(tenant.Reactivate);
    }

    [Fact]
    public async Task TenantSlugMustBeUniqueCaseInsensitively()
    {
        string slug = $"salon-{Guid.NewGuid():N}"[..16];

        // Slug kurali (^[a-z0-9](?:[a-z0-9-]{0,62}[a-z0-9])?$) buyuk harfi domain'de reddeder;
        // ayni slug'in ikinci kaydini unique index yakalar.
        Assert.Throws<ArgumentException>(() =>
            Tenant.Create(slug.ToUpperInvariant(), "Upper Salon", testTime));

        await using TenantManagementDbContext dbContext = CreateDbContext();
        dbContext.Tenants.Add(Tenant.Create(slug, "First Salon", testTime));
        dbContext.Tenants.Add(Tenant.Create(slug, "Second Salon", testTime));

        await Assert.ThrowsAsync<DbUpdateException>(() => dbContext.SaveChangesAsync());
    }

    [Fact]
    public async Task UserCanHaveOnlyOneMembershipPerTenant()
    {
        Tenant tenant = Tenant.Create(
            slug: $"salon-{Guid.NewGuid():N}"[..16],
            displayName: "Salon Demo",
            createdAtUtc: testTime);
        Guid userAccountId = Guid.CreateVersion7();
        tenant.AddMembership(userAccountId, TenantMembershipRole.BusinessOwner, testTime);
        tenant.AddMembership(userAccountId, TenantMembershipRole.Staff, testTime, Guid.CreateVersion7());

        await using TenantManagementDbContext dbContext = CreateDbContext();
        dbContext.Tenants.Add(tenant);

        await Assert.ThrowsAsync<DbUpdateException>(() => dbContext.SaveChangesAsync());
    }

    [Fact]
    public void BusinessOwnerMembershipCannotBeBranchScoped()
    {
        Assert.Throws<ArgumentException>(() =>
            TenantMembership.Create(
                Guid.CreateVersion7(),
                Guid.CreateVersion7(),
                TenantMembershipRole.BusinessOwner,
                testTime,
                Guid.CreateVersion7()));
    }

    private TenantManagementDbContext CreateDbContext()
    {
        DbContextOptions<TenantManagementDbContext> options =
            new DbContextOptionsBuilder<TenantManagementDbContext>()
                .UseNpgsql(DatabaseConnectionString)
                .Options;

        return new TenantManagementDbContext(options);
    }

    private static string GetAdminConnectionString()
    {
        return Environment.GetEnvironmentVariable("REZSAAS_TEST_POSTGRES_CONNECTION_STRING")
            ?? CreateAdminConnectionStringFromLocalEnvironment()
            ?? throw new InvalidOperationException(
                "Integration tests require either 'REZSAAS_TEST_POSTGRES_CONNECTION_STRING' "
                + "or a local '.env' file at the repository root.");
    }

    private static string? CreateAdminConnectionStringFromLocalEnvironment()
    {
        string? environmentPath = FindEnvironmentPath();

        if (environmentPath is null)
        {
            return null;
        }

        Dictionary<string, string> values = ReadEnvironmentFile(environmentPath);
        NpgsqlConnectionStringBuilder builder = new()
        {
            Host = GetRequiredValue(values, "REZSAAS_POSTGRES_HOST"),
            Port = int.Parse(
                GetRequiredValue(values, "REZSAAS_POSTGRES_PORT"),
                CultureInfo.InvariantCulture),
            Database = "postgres",
            Username = GetRequiredValue(values, "REZSAAS_POSTGRES_USER"),
            Password = GetRequiredValue(values, "REZSAAS_POSTGRES_PASSWORD"),
        };

        return builder.ConnectionString;
    }

    private string CreateDatabaseConnectionString()
    {
        NpgsqlConnectionStringBuilder builder = new(GetAdminConnectionString())
        {
            Database = databaseName,
        };

        return builder.ConnectionString;
    }

    private async Task CreateDatabaseAsync()
    {
        await using NpgsqlConnection connection = new(GetAdminConnectionString());
        await connection.OpenAsync();

        await using NpgsqlCommand command = connection.CreateCommand();
        command.CommandText = $"CREATE DATABASE {QuoteIdentifier(databaseName)}";
        await command.ExecuteNonQueryAsync();
    }

    private async Task DropDatabaseAsync()
    {
        await using NpgsqlConnection connection = new(GetAdminConnectionString());
        await connection.OpenAsync();

        await using (NpgsqlCommand terminateConnections = connection.CreateCommand())
        {
            terminateConnections.CommandText =
                "SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE datname = $1";
            terminateConnections.Parameters.AddWithValue(databaseName);
            await terminateConnections.ExecuteNonQueryAsync();
        }

        await using NpgsqlCommand dropDatabase = connection.CreateCommand();
        dropDatabase.CommandText = $"DROP DATABASE IF EXISTS {QuoteIdentifier(databaseName)}";
        await dropDatabase.ExecuteNonQueryAsync();
    }

    private static string? FindEnvironmentPath()
    {
        DirectoryInfo? directory = new(Directory.GetCurrentDirectory());

        while (directory is not null)
        {
            string environmentPath = Path.Combine(directory.FullName, ".env");

            if (File.Exists(environmentPath))
            {
                return environmentPath;
            }

            directory = directory.Parent;
        }

        return null;
    }

    private static string GetRequiredValue(
        Dictionary<string, string> values,
        string key)
    {
        if (!values.TryGetValue(key, out string? value) || string.IsNullOrWhiteSpace(value))
        {
            throw new InvalidOperationException(
                $"Local '.env' value '{key}' is required for integration tests.");
        }

        return value;
    }

    private static string QuoteIdentifier(string identifier)
    {
        using NpgsqlCommandBuilder builder = new();
        return builder.QuoteIdentifier(identifier);
    }

    private static Dictionary<string, string> ReadEnvironmentFile(string path)
    {
        Dictionary<string, string> values = new(StringComparer.OrdinalIgnoreCase);

        foreach (string rawLine in File.ReadAllLines(path))
        {
            string line = rawLine.Trim();

            if (line.Length == 0 || line.StartsWith('#'))
            {
                continue;
            }

            string[] parts = line.Split('=', 2);

            if (parts.Length != 2 || string.IsNullOrWhiteSpace(parts[0]))
            {
                throw new InvalidOperationException($"Invalid local '.env' entry: '{line}'.");
            }

            values[parts[0].Trim()] = TrimOptionalQuotes(parts[1].Trim());
        }

        return values;
    }

    private static string TrimOptionalQuotes(string value)
    {
        if (value.Length >= 2
            && ((value[0] == '"' && value[^1] == '"')
                || (value[0] == '\'' && value[^1] == '\'')))
        {
            return value[1..^1];
        }

        return value;
    }

    private sealed class FixedTimeProvider : TimeProvider
    {
        private readonly DateTimeOffset utcNow;

        public FixedTimeProvider(DateTimeOffset utcNow)
        {
            this.utcNow = utcNow;
        }

        public override DateTimeOffset GetUtcNow()
        {
            return utcNow;
        }
    }
}
