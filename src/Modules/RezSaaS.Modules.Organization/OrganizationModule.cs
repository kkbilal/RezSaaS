using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Routing;
using RezSaaS.BuildingBlocks.Modularity;
using RezSaaS.BuildingBlocks.Tenancy;
using RezSaaS.Modules.Organization.Application;
using RezSaaS.Modules.Organization.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;

namespace RezSaaS.Modules.Organization;

public sealed class OrganizationModule : ModuleBase
{
    public override string Name => "Organization";

    public override void AddServices(IServiceCollection services, IConfiguration configuration)
    {
        string connectionString = configuration.GetConnectionString(OrganizationDbContext.ConnectionStringName)
            ?? throw new InvalidOperationException(
                $"Connection string '{OrganizationDbContext.ConnectionStringName}' is required.");

        services.AddDbContext<OrganizationDbContext>(
            options => options.UseNpgsql(connectionString));
        services.AddOptions<PublicBusinessDirectoryOptions>()
            .Bind(configuration.GetSection(PublicBusinessDirectoryOptions.SectionName))
            .Validate(
                options => options.PermitLimit > 0
                    && options.WindowMinutes > 0
                    && options.DefaultTake > 0
                    && options.MaxTake >= options.DefaultTake,
                "Public discovery options must use positive values and MaxTake must be at least DefaultTake.")
            .ValidateOnStart();
        services.AddScoped<PublicBusinessDirectoryService>();
        services.AddScoped<BusinessEntityLabelQueryService>();
        services.AddScoped<BusinessProfileSettingsService>();
        services.AddScoped<BusinessProvisioningService>();
        services.AddScoped<BranchManagementService>();
        services.AddScoped<StaffManagementService>();
        services.AddScoped<SkillManagementService>();
        services.AddScoped<StaffSkillService>();
    }

    public override void MapEndpoints(IEndpointRouteBuilder endpoints)
    {
        RouteGroupBuilder publicBusinesses = endpoints
            .MapGroup("/api/public/businesses")
            .WithTags("Public Businesses")
            .RequireRateLimiting(OrganizationRateLimitPolicyNames.PublicDiscovery);

        publicBusinesses.MapGet(
                string.Empty,
                async (
                    string? searchText,
                    string? categoryKey,
                    string? city,
                    string? district,
                    int? take,
                    PublicBusinessDirectoryService directoryService,
                    IActiveTenantDirectory activeTenantDirectory,
                    CancellationToken cancellationToken) =>
                {
                    IReadOnlyCollection<PublicBusinessSummaryView> businesses =
                        await directoryService.SearchAsync(
                            new PublicBusinessSearchQuery(
                                searchText,
                                categoryKey,
                                city,
                                district,
                                take),
                            cancellationToken);

                    // Suspended/Closed tenant'lar gizlenir. Eskiden ilk 500 aktif tenant cekilip
                    // filtreleniyordu (501. tenant hic gorunmezdi); artik sonuc tenant'lari dogrudan
                    // durum sozlesmesine soruluyor.
                    IReadOnlyCollection<Guid> activeTenantIds =
                        await activeTenantDirectory.FilterActiveTenantIdsAsync(
                            businesses.Select(business => business.TenantId).Distinct().ToList(),
                            cancellationToken);

                    IReadOnlyCollection<PublicBusinessSummaryView> activeBusinesses =
                        businesses
                            .Where(business => activeTenantIds.Contains(business.TenantId))
                            .ToList();

                    return Results.Ok(activeBusinesses);
                })
            .Produces<IReadOnlyCollection<PublicBusinessSummaryView>>();

        // Canli arama (typeahead): isletme adi prefix'i. Agir /businesses aramasindan AYRI --
        // City/District alt-sorgusu yok, take<=10. Debounce'lu client tus basina bunu cagirir.
        publicBusinesses.MapGet(
                "/suggest",
                async (
                    string? q,
                    int? take,
                    PublicBusinessDirectoryService directoryService,
                    IActiveTenantDirectory activeTenantDirectory,
                    CancellationToken cancellationToken) =>
                {
                    IReadOnlyCollection<Guid> activeTenantIds =
                        await activeTenantDirectory.GetActiveTenantIdsAsync(500, cancellationToken);

                    IReadOnlyCollection<PublicBusinessSuggestView> suggestions =
                        await directoryService.SuggestAsync(
                            q ?? string.Empty,
                            take ?? 8,
                            activeTenantIds,
                            cancellationToken);

                    return Results.Ok(suggestions);
                })
            .Produces<IReadOnlyCollection<PublicBusinessSuggestView>>();
    }
}
