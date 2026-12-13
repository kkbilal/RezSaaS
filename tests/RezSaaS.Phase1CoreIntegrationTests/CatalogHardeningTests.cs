using System.Globalization;
using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Options;
using Npgsql;
using RezSaaS.BuildingBlocks.Booking;
using RezSaaS.BuildingBlocks.Paging;
using RezSaaS.BuildingBlocks.Tenancy;
using RezSaaS.BuildingBlocks.Text;
using RezSaaS.Modules.Admin.Infrastructure.Auditing;
using RezSaaS.Modules.Admin.Infrastructure.Persistence;
using RezSaaS.Modules.Catalog.Application;
using RezSaaS.Modules.Catalog.Domain;
using RezSaaS.Modules.Catalog.Infrastructure.Persistence;
using RezSaaS.Modules.Organization.Application;
using RezSaaS.Modules.Organization.Domain;
using RezSaaS.Modules.Organization.Infrastructure.Persistence;
using RezSaaS.Modules.Resources.Application;
using RezSaaS.Modules.Resources.Infrastructure.Persistence;

namespace RezSaaS.Phase1CoreIntegrationTests;

/// <summary>
/// Regresyon testleri: audit JSON kacisi, sube PATCH semantigi, slug kurali, kaynak/tur
/// dogrulamalari, TR-fold isletme aramasi ve sayfalama tasmasi.
/// </summary>
public sealed class CatalogHardeningTests : IAsyncLifetime
{
    private const string TrickyName = "Saç \"Premium\" Bak\\ım";

    private readonly string databaseName = $"rezsaas_catalog_hardening_{Guid.NewGuid():N}";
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

        await using (OrganizationDbContext dbContext = new(CreateOptions<OrganizationDbContext>()))
        {
            await dbContext.Database.MigrateAsync();
        }

        await using (CatalogDbContext dbContext = new(CreateOptions<CatalogDbContext>()))
        {
            await dbContext.Database.MigrateAsync();
        }

        await using (ResourcesDbContext dbContext = new(CreateOptions<ResourcesDbContext>()))
        {
            await dbContext.Database.MigrateAsync();
        }
    }

    public async Task DisposeAsync()
    {
        NpgsqlConnection.ClearAllPools();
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
    public async Task AuditDetailsWithQuoteAndBackslashAreValidJson()
    {
        Guid tenantId = Guid.CreateVersion7();
        Guid actor = Guid.CreateVersion7();
        TenantContextAccessor accessor = new() { TenantId = tenantId };

        await using CatalogDbContext catalog = new(CreateOptions<CatalogDbContext>(), accessor);
        await using OrganizationDbContext organization = new(CreateOptions<OrganizationDbContext>(), accessor);
        await using ResourcesDbContext resources = new(CreateOptions<ResourcesDbContext>(), accessor);

        ServiceManagementService services = new(catalog, accessor, CreateAuditRecorder(), Clock());
        SkillManagementService skills = new(organization, accessor, CreateAuditRecorder(), Clock());
        ResourceTypeManagementService resourceTypes = new(
            resources, accessor, CreateAuditRecorder(), Clock(), new ResourceTypeUsageLookup(catalog));

        ServiceManagementResult service = await services.CreateAsync(
            new CreateServiceCommand(actor, TrickyName, "hair"));
        var skill = await skills.CreateAsync(new CreateSkillCommand(actor, TrickyName));
        ResourceTypeManagementResult resourceType =
            await resourceTypes.CreateAsync(actor, "lavabo\\\"1", TrickyName);

        Assert.True(service.Succeeded, service.ErrorCode);
        Assert.True(skill.Succeeded, skill.ErrorCode);
        Assert.True(resourceType.Succeeded, resourceType.ErrorCode);

        await using AdminDbContext admin = new(CreateOptions<AdminDbContext>());
        List<string> details = await admin.AdminAuditLogEntries
            .Where(entry => entry.ActorUserAccountId == actor)
            .Select(entry => entry.DetailsJson)
            .ToListAsync();

        Assert.Equal(3, details.Count);
        foreach (string json in details)
        {
            using JsonDocument document = JsonDocument.Parse(json);
            Assert.Equal(tenantId, document.RootElement.GetProperty("tenantId").GetGuid());
        }

        Assert.Contains(details, json =>
            JsonDocument.Parse(json).RootElement.TryGetProperty("name", out JsonElement name)
            && name.GetString() == TrickyName);
        Assert.Contains(details, json =>
            JsonDocument.Parse(json).RootElement.TryGetProperty("key", out JsonElement key)
            && key.GetString() == "lavabo\\\"1");
    }

    [Fact]
    public async Task BranchPatchKeepsOmittedFieldsAndValidatesLengths()
    {
        (Guid tenantId, BranchManagementService branches, OrganizationDbContext organization) =
            await SeedBusinessAsync("atlas-hair");
        await using OrganizationDbContext organizationScope = organization;
        Guid actor = Guid.CreateVersion7();

        BranchManagementResult created = await branches.CreateAsync(
            new CreateBranchCommand(actor, "kadikoy", "Kadıköy", "Europe/Istanbul",
                "İstanbul", "Kadıköy", "Sok 1"));
        Assert.True(created.Succeeded, created.ErrorCode);
        Guid branchId = created.Branch!.Id;

        BranchManagementResult renamed = await branches.UpdateAsync(
            new UpdateBranchCommand(actor, branchId, "Yalnız Ad", null, null, null));
        Assert.True(renamed.Succeeded, renamed.ErrorCode);
        Assert.Equal("İstanbul", renamed.Branch!.City);
        Assert.Equal("Kadıköy", renamed.Branch.District);
        Assert.Equal("Sok 1", renamed.Branch.AddressLine);
        Assert.Equal("Yalnız Ad", renamed.Branch.DisplayName);

        BranchManagementResult cityOnly = await branches.UpdateAsync(
            new UpdateBranchCommand(actor, branchId, null, "Ankara", null, null));
        Assert.True(cityOnly.Succeeded, cityOnly.ErrorCode);
        Assert.Equal("Ankara", cityOnly.Branch!.City);
        Assert.Equal("Yalnız Ad", cityOnly.Branch.DisplayName);

        BranchManagementResult wipeCity = await branches.UpdateAsync(
            new UpdateBranchCommand(actor, branchId, null, "  ", null, null));
        Assert.Equal(BranchManagementService.InvalidRequest, wipeCity.ErrorCode);

        BranchManagementResult longDistrict = await branches.UpdateAsync(
            new UpdateBranchCommand(actor, branchId, null, null, new string('x', 121), null));
        Assert.Equal(BranchManagementService.InvalidRequest, longDistrict.ErrorCode);

        BranchManagementResult longAddress = await branches.CreateAsync(
            new CreateBranchCommand(actor, "moda", "Moda", "Europe/Istanbul",
                "İstanbul", "Kadıköy", new string('a', 301)));
        Assert.Equal(BranchManagementService.InvalidRequest, longAddress.ErrorCode);

        BranchManagementResult longCity = await branches.CreateAsync(
            new CreateBranchCommand(actor, "moda", "Moda", "Europe/Istanbul",
                new string('c', 1200), "Kadıköy", "Sok"));
        Assert.Equal(BranchManagementService.InvalidRequest, longCity.ErrorCode);

        Assert.True(await branches.ExistsAsync(branchId));
        Assert.False(await branches.ExistsAsync(Guid.CreateVersion7()));
        Assert.NotEqual(Guid.Empty, tenantId);
    }

    [Theory]
    [InlineData("kadıköy şube")]
    [InlineData("ali'nin-yeri")]
    [InlineData("çiçek")]
    [InlineData("-start")]
    [InlineData("end-")]
    [InlineData("back\\slash")]
    public async Task InvalidSlugsAreRejected(string slug)
    {
        Assert.False(SlugRule.IsValid(slug));

        (_, BranchManagementService branches, OrganizationDbContext organization) =
            await SeedBusinessAsync("atlas-hair");
        await using OrganizationDbContext organizationScope = organization;

        BranchManagementResult branch = await branches.CreateAsync(
            new CreateBranchCommand(Guid.CreateVersion7(), slug, "Şube", "Europe/Istanbul",
                "İstanbul", "Kadıköy", string.Empty));
        Assert.Equal(BranchManagementService.InvalidRequest, branch.ErrorCode);

        await using OrganizationDbContext provisioningContext = new(CreateOptions<OrganizationDbContext>());
        BusinessProvisioningService provisioning = new(provisioningContext, CreateAuditRecorder(), Clock());
        BusinessProvisioningResult business = await provisioning.CreateAsync(
            new CreateBusinessCommand(Guid.CreateVersion7(), Guid.CreateVersion7(), slug, "Salon", "hair"));
        Assert.False(business.Succeeded);
        Assert.Equal(BusinessProvisioningService.InvalidRequest, business.ErrorCode);

        Assert.Throws<ArgumentException>(() =>
            Business.Create(Guid.CreateVersion7(), slug, "Salon", "hair", testTime));
    }

    [Fact]
    public void ValidSlugsAreAccepted()
    {
        Assert.True(SlugRule.IsValid("a"));
        Assert.True(SlugRule.IsValid("atlas-hair-2"));
        Assert.True(SlugRule.IsValid(new string('a', 64)));
        Assert.False(SlugRule.IsValid(new string('a', 65)));
        Assert.False(SlugRule.IsValid("Upper"));
    }

    [Fact]
    public async Task ResourceTypeRequiredByActiveVariantCannotBeDeletedAndDuplicateKeyConflicts()
    {
        Guid tenantId = Guid.CreateVersion7();
        Guid actor = Guid.CreateVersion7();
        TenantContextAccessor accessor = new() { TenantId = tenantId };
        await using CatalogDbContext catalog = new(CreateOptions<CatalogDbContext>(), accessor);
        await using ResourcesDbContext resources = new(CreateOptions<ResourcesDbContext>(), accessor);
        ResourceTypeManagementService resourceTypes = new(
            resources, accessor, CreateAuditRecorder(), Clock(), new ResourceTypeUsageLookup(catalog));

        ResourceTypeManagementResult type = await resourceTypes.CreateAsync(actor, "lavabo", "Lavabo");
        Assert.True(type.Succeeded, type.ErrorCode);

        ResourceTypeManagementResult duplicate = await resourceTypes.CreateAsync(actor, "LAVABO", "Lavabo 2");
        Assert.Equal(ResourceTypeManagementService.KeyConflict, duplicate.ErrorCode);

        Service service = Service.Create(tenantId, "Boya", "hair", testTime);
        catalog.Services.Add(service);
        catalog.ServiceVariants.Add(ServiceVariant.Create(
            tenantId, service.Id, "Kısa", 30, 100m, "TRY", testTime, type.ResourceType!.Id));
        await catalog.SaveChangesAsync();

        ResourceTypeManagementResult blocked = await resourceTypes.DeleteAsync(actor, type.ResourceType.Id);
        Assert.Equal(ResourceTypeManagementService.ResourceTypeInUse, blocked.ErrorCode);

        // Hizmet arsivlenince tur silinebilir.
        service.Archive();
        await catalog.SaveChangesAsync();

        ResourceTypeManagementResult deleted = await resourceTypes.DeleteAsync(actor, type.ResourceType.Id);
        Assert.True(deleted.Succeeded, deleted.ErrorCode);
    }

    [Fact]
    public async Task ResourceCommandsRequireRouteBranchToMatch()
    {
        Guid tenantId = Guid.CreateVersion7();
        Guid actor = Guid.CreateVersion7();
        Guid branchA = Guid.CreateVersion7();
        Guid branchB = Guid.CreateVersion7();
        TenantContextAccessor accessor = new() { TenantId = tenantId };
        await using CatalogDbContext catalog = new(CreateOptions<CatalogDbContext>(), accessor);
        await using ResourcesDbContext resources = new(CreateOptions<ResourcesDbContext>(), accessor);
        ResourceTypeManagementService resourceTypes = new(
            resources, accessor, CreateAuditRecorder(), Clock(), new ResourceTypeUsageLookup(catalog));
        ResourceManagementService resourceService = new(resources, accessor, CreateAuditRecorder(), Clock());

        ResourceTypeManagementResult type = await resourceTypes.CreateAsync(actor, "chair", "Koltuk");
        ResourceManagementResult created = await resourceService.CreateAsync(
            actor, branchB, type.ResourceType!.Id, "Koltuk 1");
        Assert.True(created.Succeeded, created.ErrorCode);
        Guid resourceId = created.Resource!.Id;

        Assert.Equal(
            ResourceManagementService.ResourceNotFound,
            (await resourceService.MarkOutOfServiceAsync(actor, branchA, resourceId)).ErrorCode);
        Assert.Equal(
            ResourceManagementService.ResourceNotFound,
            (await resourceService.RenameAsync(actor, branchA, resourceId, "Yeni Ad")).ErrorCode);
        Assert.Equal(
            ResourceManagementService.ResourceNotFound,
            (await resourceService.RestoreAsync(actor, branchA, resourceId)).ErrorCode);

        ResourceManagementResult outOfService =
            await resourceService.MarkOutOfServiceAsync(actor, branchB, resourceId);
        Assert.True(outOfService.Succeeded, outOfService.ErrorCode);
    }

    [Fact]
    public async Task StaffCreateRejectsUserAccountIdAndProfileRejectsNumericPolicy()
    {
        (Guid tenantId, BranchManagementService branches, OrganizationDbContext organization) =
            await SeedBusinessAsync("atlas-hair");
        await using OrganizationDbContext organizationScope = organization;
        TenantContextAccessor accessor = new() { TenantId = tenantId };
        Guid actor = Guid.CreateVersion7();

        BranchManagementResult branch = await branches.CreateAsync(
            new CreateBranchCommand(actor, "merkez", "Merkez", "Europe/Istanbul",
                "İstanbul", "Kadıköy", string.Empty));

        StaffManagementService staff = new(
            organization, accessor, CreateAuditRecorder(), new NoUpcomingAppointments(), Clock());
        StaffManagementResult withAccount = await staff.CreateAsync(
            new CreateStaffCommand(actor, branch.Branch!.Id, "Ayşe Usta", Guid.CreateVersion7()));
        Assert.Equal(StaffManagementService.InvalidRequest, withAccount.ErrorCode);

        StaffManagementResult calendarOnly = await staff.CreateAsync(
            new CreateStaffCommand(actor, branch.Branch.Id, "Ayşe Usta", null));
        Assert.True(calendarOnly.Succeeded, calendarOnly.ErrorCode);

        BusinessProfileSettingsService profile = new(organization, accessor, CreateAuditRecorder(), Clock());
        BusinessProfileSettingsResult numeric = await profile.UpdateAsync(
            new UpdateBusinessProfileSettingsCommand(
                actor, "Atlas Hair", string.Empty, string.Empty, "Atlas Hair", string.Empty, "0", null));
        Assert.False(numeric.Succeeded);
    }

    [Fact]
    public async Task VariantPriceAboveColumnRangeIsRejected()
    {
        Guid tenantId = Guid.CreateVersion7();
        TenantContextAccessor accessor = new() { TenantId = tenantId };
        await using CatalogDbContext catalog = new(CreateOptions<CatalogDbContext>(), accessor);
        Service service = Service.Create(tenantId, "Kesim", "hair", testTime);
        catalog.Services.Add(service);
        await catalog.SaveChangesAsync();

        ServiceVariantManagementService variants = new(catalog, accessor, CreateAuditRecorder(), Clock());
        ServiceVariantManagementResult tooExpensive = await variants.CreateAsync(
            new CreateServiceVariantCommand(
                Guid.CreateVersion7(), service.Id, "Uzun", 30, 100_000_000_000m, "TRY", null));
        Assert.Equal(ServiceVariantManagementService.InvalidRequest, tooExpensive.ErrorCode);

        ServiceVariantManagementResult max = await variants.CreateAsync(
            new CreateServiceVariantCommand(
                Guid.CreateVersion7(), service.Id, "Uzun", 30, ServiceVariantManagementService.MaxPriceAmount, "TRY", null));
        Assert.True(max.Succeeded, max.ErrorCode);
    }

    [Fact]
    public async Task PublicSearchAndSuggestAreTurkishFolded()
    {
        Guid tenantId = Guid.CreateVersion7();
        await using (OrganizationDbContext seed = new(CreateOptions<OrganizationDbContext>()))
        {
            seed.Businesses.Add(Business.Create(tenantId, "isik-kuafor", "IŞIK Kuaför", "hair", testTime));
            await seed.SaveChangesAsync();
        }

        await using OrganizationDbContext organization = new(CreateOptions<OrganizationDbContext>());
        PublicBusinessDirectoryService directory = new(
            organization, Options.Create(new PublicBusinessDirectoryOptions()));

        IReadOnlyCollection<PublicBusinessSummaryView> search = await directory.SearchAsync(
            new PublicBusinessSearchQuery("isik", null, null, null, null));
        Assert.Contains(search, business => business.Slug == "isik-kuafor");

        IReadOnlyCollection<PublicBusinessSummaryView> searchTr = await directory.SearchAsync(
            new PublicBusinessSearchQuery("kuaför", null, null, null, null));
        Assert.Contains(searchTr, business => business.Slug == "isik-kuafor");

        IReadOnlyCollection<PublicBusinessSuggestView> suggest =
            await directory.SuggestAsync("ışı", 8, [tenantId]);
        Assert.Contains(suggest, business => business.Slug == "isik-kuafor");

        IReadOnlyCollection<PublicBusinessSuggestView> wildcard =
            await directory.SuggestAsync("%%", 8, [tenantId]);
        Assert.Empty(wildcard);

        PublicBusinessTenantReference? reference =
            await directory.GetTenantReferenceBySlugAsync("ISIK-KUAFOR");
        Assert.Equal(tenantId, reference?.TenantId);
    }

    [Fact]
    public void PageRequestClampsHugePagesWithoutOverflow()
    {
        (int page, int pageSize, int skip) = PageRequest.Normalize(int.MaxValue, 20);
        Assert.Equal(PageRequest.MaxPage, page);
        Assert.Equal(20, pageSize);
        Assert.True(skip >= 0);
        Assert.Equal((PageRequest.MaxPage - 1) * 20, skip);
        Assert.Equal(0, PageRequest.ComputeSkip(int.MinValue, 20));
        Assert.Equal(1, PageRequest.ClampPage(-5));
    }

    private async Task<(Guid TenantId, BranchManagementService Service, OrganizationDbContext Context)>
        SeedBusinessAsync(string slug)
    {
        Guid tenantId = Guid.CreateVersion7();
        TenantContextAccessor accessor = new() { TenantId = tenantId };
        OrganizationDbContext organization = new(CreateOptions<OrganizationDbContext>(), accessor);
        organization.Businesses.Add(Business.Create(tenantId, slug + "-" + tenantId.ToString("N")[..8], "Atlas Hair", "hair", testTime));
        await organization.SaveChangesAsync();

        return (tenantId, new BranchManagementService(organization, accessor, CreateAuditRecorder(), Clock()), organization);
    }

    private AdminAuditLogRecorder CreateAuditRecorder()
    {
        return new AdminAuditLogRecorder(new AdminDbContext(CreateOptions<AdminDbContext>()));
    }

    private FixedClock Clock() => new(testTime);

    private DbContextOptions<TContext> CreateOptions<TContext>()
        where TContext : DbContext
    {
        NpgsqlConnectionStringBuilder builder = new(GetAdminConnectionString())
        {
            Database = databaseName,
        };

        return new DbContextOptionsBuilder<TContext>()
            .UseNpgsql(builder.ConnectionString)
            .Options;
    }

    private static string GetAdminConnectionString()
    {
        string? fromEnvironment = Environment.GetEnvironmentVariable("REZSAAS_TEST_POSTGRES_CONNECTION_STRING");
        if (fromEnvironment is not null)
        {
            return fromEnvironment;
        }

        DirectoryInfo? directory = new(Directory.GetCurrentDirectory());
        while (directory is not null && !File.Exists(Path.Combine(directory.FullName, ".env")))
        {
            directory = directory.Parent;
        }

        if (directory is null)
        {
            throw new InvalidOperationException(
                "Integration tests require either 'REZSAAS_TEST_POSTGRES_CONNECTION_STRING' "
                + "or a local '.env' file at the repository root.");
        }

        Dictionary<string, string> values = new(StringComparer.OrdinalIgnoreCase);
        foreach (string rawLine in File.ReadAllLines(Path.Combine(directory.FullName, ".env")))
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

    private static string QuoteIdentifier(string identifier)
    {
        using NpgsqlCommandBuilder builder = new();
        return builder.QuoteIdentifier(identifier);
    }

    private sealed class FixedClock(DateTimeOffset utcNow) : TimeProvider
    {
        public override DateTimeOffset GetUtcNow() => utcNow;
    }

    private sealed class NoUpcomingAppointments : IStaffAppointmentGuard
    {
        public Task<bool> HasUpcomingActiveAppointmentsAsync(
            Guid tenantId,
            Guid staffMemberId,
            DateTimeOffset asOfUtc,
            CancellationToken cancellationToken = default) => Task.FromResult(false);
    }
}
