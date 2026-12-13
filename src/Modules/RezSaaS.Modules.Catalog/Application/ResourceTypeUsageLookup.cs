using Microsoft.EntityFrameworkCore;
using RezSaaS.BuildingBlocks.Catalog;
using RezSaaS.Modules.Catalog.Domain;
using RezSaaS.Modules.Catalog.Infrastructure.Persistence;

namespace RezSaaS.Modules.Catalog.Application;

/// <summary>
/// <see cref="IResourceTypeUsageLookup"/> uygulamasi: explicit tenantId ile filtreler.
/// </summary>
public sealed class ResourceTypeUsageLookup : IResourceTypeUsageLookup
{
    private readonly CatalogDbContext dbContext;

    public ResourceTypeUsageLookup(CatalogDbContext dbContext)
    {
        this.dbContext = dbContext;
    }

    public async Task<bool> IsRequiredByActiveServiceVariantsAsync(
        Guid tenantId,
        Guid resourceTypeId,
        CancellationToken cancellationToken = default)
    {
        if (tenantId == Guid.Empty || resourceTypeId == Guid.Empty)
        {
            return false;
        }

        return await dbContext.ServiceVariants
            .IgnoreQueryFilters()
            .AsNoTracking()
            .Where(variant => variant.TenantId == tenantId
                && variant.RequiredResourceTypeId == resourceTypeId)
            .Join(
                dbContext.Services
                    .IgnoreQueryFilters()
                    .Where(service => service.TenantId == tenantId
                        && service.Status != ServiceStatus.Archived),
                variant => variant.ServiceId,
                service => service.Id,
                (variant, service) => variant.Id)
            .AnyAsync(cancellationToken);
    }
}
