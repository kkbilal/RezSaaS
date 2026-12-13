using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using RezSaaS.BuildingBlocks.Time;
using RezSaaS.BuildingBlocks.Auditing;
using RezSaaS.BuildingBlocks.Tenancy;
using RezSaaS.BuildingBlocks.Text;
using RezSaaS.Modules.Organization.Domain;
using RezSaaS.Modules.Organization.Infrastructure.Persistence;

namespace RezSaaS.Modules.Organization.Application;

public sealed class BranchManagementService
{
    public const string InvalidRequest = "BRANCH_INVALID_REQUEST";
    public const string MissingTenantContext = "MISSING_TENANT_CONTEXT";
    public const string BusinessNotFound = "BUSINESS_NOT_FOUND";
    public const string BranchNotFound = "BRANCH_NOT_FOUND";
    public const string BranchHasStaff = "BRANCH_HAS_STAFF";
    public const string SlugConflict = "BRANCH_SLUG_CONFLICT";
    public const string InvalidTimeZone = "BRANCH_INVALID_TIMEZONE";

    private readonly IAuditLogRecorder auditLogRecorder;
    private readonly OrganizationDbContext dbContext;
    private readonly ITenantContextAccessor tenantContextAccessor;
    private readonly TimeProvider timeProvider;

    public BranchManagementService(
        OrganizationDbContext dbContext,
        ITenantContextAccessor tenantContextAccessor,
        IAuditLogRecorder auditLogRecorder,
        TimeProvider timeProvider)
    {
        this.dbContext = dbContext;
        this.tenantContextAccessor = tenantContextAccessor;
        this.auditLogRecorder = auditLogRecorder;
        this.timeProvider = timeProvider;
    }

    public async Task<BranchManagementResult> ListAsync(
        CancellationToken cancellationToken = default)
    {
        if (tenantContextAccessor.TenantId is not { } tenantId)
        {
            return BranchManagementResult.Failure(MissingTenantContext);
        }

        List<BranchView> branches = await dbContext.Branches
            .AsNoTracking()
            .Where(entity => entity.TenantId == tenantId)
            .OrderBy(entity => entity.DisplayName)
            .Select(entity => ToView(entity))
            .ToListAsync(cancellationToken);

        return BranchManagementResult.SuccessList(branches);
    }

    public async Task<BranchManagementResult> GetByIdAsync(
        Guid branchId,
        CancellationToken cancellationToken = default)
    {
        if (tenantContextAccessor.TenantId is null)
        {
            return BranchManagementResult.Failure(MissingTenantContext);
        }

        BranchView? branch = await dbContext.Branches
            .AsNoTracking()
            .Where(entity => entity.Id == branchId)
            .Select(entity => ToView(entity))
            .FirstOrDefaultAsync(cancellationToken);

        return branch is not null
            ? BranchManagementResult.Success(branch)
            : BranchManagementResult.Failure(BranchNotFound);
    }

    /// <summary>
    /// Sube mevcut tenant icinde var mi (archive = silme oldugu icin "var" = aktif).
    /// Tenant context yoksa false doner. Diger modullerin sube altindaki yazma komutlari
    /// (calisma saatleri, kaynaklar) API composer'inda bu kontrolu kullanir.
    /// </summary>
    public async Task<bool> ExistsAsync(
        Guid branchId,
        CancellationToken cancellationToken = default)
    {
        if (tenantContextAccessor.TenantId is not { } tenantId || branchId == Guid.Empty)
        {
            return false;
        }

        return await dbContext.Branches
            .AsNoTracking()
            .AnyAsync(entity => entity.TenantId == tenantId && entity.Id == branchId, cancellationToken);
    }

    public async Task<BranchManagementResult> CreateAsync(
        CreateBranchCommand command,
        CancellationToken cancellationToken = default)
    {
        if (tenantContextAccessor.TenantId is not { } tenantId)
        {
            return BranchManagementResult.Failure(MissingTenantContext);
        }

        if (!IsCreateValid(command))
        {
            return BranchManagementResult.Failure(InvalidRequest);
        }

        Guid? businessId = await dbContext.Businesses
            .Where(entity => entity.TenantId == tenantId
                && entity.Status == BusinessStatus.Active)
            .Select(entity => (Guid?)entity.Id)
            .FirstOrDefaultAsync(cancellationToken);

        if (businessId is null)
        {
            return BranchManagementResult.Failure(BusinessNotFound);
        }

        string upperSlug = command.Slug.Trim().ToUpperInvariant();
        bool slugExists = await dbContext.Branches
            .AnyAsync(entity => entity.TenantId == tenantId
                && entity.NormalizedSlug == upperSlug,
                cancellationToken);

        if (slugExists)
        {
            return BranchManagementResult.Failure(SlugConflict);
        }

        // LANSMAN BLOKAJI FIX: TimeZoneId ONCEDEN sadece uzunluk (1-80) kontrol ediliyordu,
        // GECERLI bir zaman dilimi olup olmadigi HIC dogrulanmiyordu. Sonuc:
        //   - "Istanbul" gibi gecersiz bir deger -> slot motoru bu subeyi SONSUZA KADAR 0 slot
        //     dondurur (200 OK, hata yok) -> salon "kimse randevu alamiyor" der, sebebini bulamaz.
        //   - "Turkey Standard Time" (Windows ID) -> backend kabul eder ama frontend
        //     Intl.DateTimeFormat RangeError ile PATLAR.
        // Cozum: gecersizse REDDET; gecerliyse saklamadan once IANA'ya NORMALIZE et
        // (DB ve API yaniti her zaman IANA olsun ki Intl asla patlamasin).
        string? normalizedTimeZoneId = TimeZoneResolution.TryNormalizeToIana(command.TimeZoneId);

        if (normalizedTimeZoneId is null)
        {
            return BranchManagementResult.Failure(InvalidTimeZone);
        }

        DateTimeOffset now = timeProvider.GetUtcNow();

        Branch branch = Branch.Create(
            tenantId,
            businessId.Value,
            command.Slug.Trim().ToLowerInvariant(),
            command.DisplayName,
            normalizedTimeZoneId,
            now,
            command.City,
            command.District,
            command.AddressLine);

        dbContext.Branches.Add(branch);
        await dbContext.SaveChangesAsync(cancellationToken);

        await auditLogRecorder.RecordAsync(
            new AuditLogRecord(
                tenantId,
                command.ActorUserAccountId,
                "organization.branch.created",
                JsonSerializer.Serialize(new { tenantId, branchId = branch.Id, slug = branch.Slug }),
                now),
            cancellationToken);

        return BranchManagementResult.Success(ToView(branch));
    }

    public async Task<BranchManagementResult> UpdateAsync(
        UpdateBranchCommand command,
        CancellationToken cancellationToken = default)
    {
        if (tenantContextAccessor.TenantId is not { } tenantId)
        {
            return BranchManagementResult.Failure(MissingTenantContext);
        }

        if (!IsUpdateValid(command))
        {
            return BranchManagementResult.Failure(InvalidRequest);
        }

        Branch? branch = await dbContext.Branches
            .FirstOrDefaultAsync(entity => entity.Id == command.BranchId, cancellationToken);

        if (branch is null)
        {
            return BranchManagementResult.Failure(BranchNotFound);
        }

        string oldDisplayName = branch.DisplayName;

        // BUG FIX: DisplayName DOGRULANIYOR (IsUpdateValid) ve audit'e "oldDisplayName ->
        // newDisplayName" YAZILIYORDU, ama entity'ye HIC UYGULANMIYORDU -- yalnizca
        // SetLocation cagriliyordu. Istek 200 OK doner, sube adi DEGISMEZDI.
        // (StaffMember.Rename bug'inin birebir aynisi; domain'de Rename metodu yoktu.)
        //
        // PATCH semantigi: null alan = DEGISMEDI. Eskiden istemcinin gondermedigi alanlar
        // bos string'e cevrilip yaziliyordu; yalnizca adi degistiren bir PATCH sube adresini
        // (city/district/addressLine) SILIYOR ve sube kesif filtrelerinden dusuyordu.
        if (command.DisplayName is not null)
        {
            branch.Rename(command.DisplayName);
        }

        branch.SetLocation(
            command.City ?? branch.City,
            command.District ?? branch.District,
            command.AddressLine ?? branch.AddressLine);

        await dbContext.SaveChangesAsync(cancellationToken);

        DateTimeOffset now = timeProvider.GetUtcNow();
        await auditLogRecorder.RecordAsync(
            new AuditLogRecord(
                tenantId,
                command.ActorUserAccountId,
                "organization.branch.updated",
                // Elle interpolasyon yerine serializer: tirnak iceren bir sube adi
                // ("Kadikoy \"Merkez\"") JSON'u bozardi.
                JsonSerializer.Serialize(new
                {
                    tenantId,
                    branchId = branch.Id,
                    oldDisplayName,
                    displayName = branch.DisplayName,
                }),
                now),
            cancellationToken);

        return BranchManagementResult.Success(ToView(branch));
    }

    public async Task<BranchManagementResult> UpdateSlotSettingsAsync(
        UpdateBranchSlotSettingsCommand command,
        CancellationToken cancellationToken = default)
    {
        if (tenantContextAccessor.TenantId is not { } tenantId)
        {
            return BranchManagementResult.Failure(MissingTenantContext);
        }

        if (command.SlotIntervalMinutes is <= 0 || command.MaxPublicSlots is <= 0)
        {
            return BranchManagementResult.Failure(InvalidRequest);
        }

        Branch? branch = await dbContext.Branches
            .FirstOrDefaultAsync(entity => entity.Id == command.BranchId, cancellationToken);

        if (branch is null)
        {
            return BranchManagementResult.Failure(BranchNotFound);
        }

        branch.SetPublicSlotSettings(command.SlotIntervalMinutes, command.MaxPublicSlots);
        await dbContext.SaveChangesAsync(cancellationToken);

        DateTimeOffset now = timeProvider.GetUtcNow();
        await auditLogRecorder.RecordAsync(
            new AuditLogRecord(
                tenantId,
                command.ActorUserAccountId,
                "organization.branch.slot-settings.updated",
                // BUG FIX: audit payload'i ELLE string-interpolate ediliyordu:
                //   ..."maxPublicSlots":{{command.MaxPublicSlots}}}
                // MaxPublicSlots NULL oldugunda bu `"maxPublicSlots":}` uretiyordu -- GECERSIZ
                // JSON. Postgres jsonb reddediyor, audit SaveChangesAsync PATLIYOR ve TUM PATCH
                // ROLLBACK oluyordu: slot ayari HIC kaydedilmiyordu (HTTP 500).
                //
                // maxPublicSlots sozlesmede NULLABLE ve GET onu null donduruyor -> subeyi
                // round-trip'leyen (oku, hepsini geri gonder) HER istemci bu 500'u aliyordu.
                //
                // Artik JSON serializer uretiyor: null -> `null`, string'ler dogru kacisla.
                // (Elle interpolasyon ayni zamanda tirnak iceren metinlerde de JSON'u bozardi.)
                JsonSerializer.Serialize(new
                {
                    tenantId,
                    branchId = branch.Id,
                    slotIntervalMinutes = command.SlotIntervalMinutes,
                    maxPublicSlots = command.MaxPublicSlots,
                }),
                now),
            cancellationToken);

        return BranchManagementResult.Success(ToView(branch));
    }

    public async Task<BranchManagementResult> ArchiveAsync(
        Guid actorUserAccountId,
        Guid branchId,
        CancellationToken cancellationToken = default)
    {
        if (tenantContextAccessor.TenantId is not { } tenantId)
        {
            return BranchManagementResult.Failure(MissingTenantContext);
        }

        Branch? branch = await dbContext.Branches
            .FirstOrDefaultAsync(entity => entity.Id == branchId, cancellationToken);

        if (branch is null)
        {
            return BranchManagementResult.Failure(BranchNotFound);
        }

        bool hasStaff = await dbContext.StaffMembers
            .AnyAsync(entity => entity.BranchId == branchId, cancellationToken);

        if (hasStaff)
        {
            return BranchManagementResult.Failure(BranchHasStaff);
        }

        dbContext.Branches.Remove(branch);
        await dbContext.SaveChangesAsync(cancellationToken);

        DateTimeOffset now = timeProvider.GetUtcNow();
        await auditLogRecorder.RecordAsync(
            new AuditLogRecord(
                tenantId,
                actorUserAccountId,
                "organization.branch.archived",
                $$"""{"tenantId":"{{tenantId}}","branchId":"{{branch.Id}}"}""",
                now),
            cancellationToken);

        return BranchManagementResult.Success(ToView(branch));
    }

    private const int MaxCityLength = 120;
    private const int MaxDistrictLength = 120;
    private const int MaxAddressLineLength = 300;

    private static bool IsCreateValid(CreateBranchCommand command)
    {
        // Konum alanlari DB kolon sinirlarini (varchar 120/120/300) asarsa eskiden
        // DbUpdateException (22001) -> HTTP 500 donuyordu; artik 400 BRANCH_INVALID_REQUEST.
        return command.ActorUserAccountId != Guid.Empty
            && IsLength(command.Slug, minLength: 2, maxLength: 64)
            && SlugRule.IsValid(command.Slug.Trim().ToLowerInvariant())
            && IsLength(command.DisplayName, minLength: 2, maxLength: 200)
            && IsLength(command.TimeZoneId, minLength: 1, maxLength: 80)
            && IsLength(command.City, minLength: 0, maxLength: MaxCityLength)
            && IsLength(command.District, minLength: 0, maxLength: MaxDistrictLength)
            && IsLength(command.AddressLine, minLength: 0, maxLength: MaxAddressLineLength);
    }

    private static bool IsUpdateValid(UpdateBranchCommand command)
    {
        // null = degismedi. Gonderilen city/district BOS olamaz (sube adresi silinemez);
        // addressLine bos gonderilirse temizlenir.
        return command.ActorUserAccountId != Guid.Empty
            && command.BranchId != Guid.Empty
            && (command.DisplayName is null
                || IsLength(command.DisplayName, minLength: 2, maxLength: 200))
            && (command.City is null
                || IsLength(command.City, minLength: 1, maxLength: MaxCityLength))
            && (command.District is null
                || IsLength(command.District, minLength: 1, maxLength: MaxDistrictLength))
            && (command.AddressLine is null
                || IsLength(command.AddressLine, minLength: 0, maxLength: MaxAddressLineLength));
    }

    private static bool IsLength(string? value, int minLength, int maxLength)
    {
        int length = value?.Trim().Length ?? 0;
        return length >= minLength && length <= maxLength;
    }

    private static BranchView ToView(Branch branch)
    {
        return new BranchView(
            branch.Id,
            branch.Slug,
            branch.DisplayName,
            branch.TimeZoneId,
            branch.City,
            branch.District,
            branch.AddressLine,
            branch.SlotIntervalMinutes,
            branch.MaxPublicSlots,
            branch.CreatedAtUtc);
    }
}
