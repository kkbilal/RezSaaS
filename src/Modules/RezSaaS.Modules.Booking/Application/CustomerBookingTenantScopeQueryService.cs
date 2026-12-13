using Microsoft.EntityFrameworkCore;
using RezSaaS.Modules.Booking.Infrastructure.Persistence;

namespace RezSaaS.Modules.Booking.Application;

// Bir musterinin randevu/talep TASIDIGI tenant'larin distinct listesi (capraz-tenant).
//
// F3: CustomerAppointmentHistoryComposer eskiden TUM aktif tenant'lari (500'e kadar) dolasip
// her biri icin ~5 sorgu kosuyordu -> O(5N) fan-out. Bu servis, musterinin GERCEKTEN
// kullandigi tenant'lari tek sorguda dondururek dongu'yu O(5 * ilgili-tenant)'a indirir
// (tipik 1-3). Index F1/F6 (CustomerUserAccountId lider) bu sorguyu ucuzlatir.
public sealed class CustomerBookingTenantScopeQueryService
{
    private readonly BookingDbContext dbContext;

    public CustomerBookingTenantScopeQueryService(BookingDbContext dbContext)
    {
        this.dbContext = dbContext;
    }

    public async Task<IReadOnlyCollection<Guid>> GetTenantIdsForCustomerAsync(
        Guid customerUserAccountId,
        CancellationToken cancellationToken = default)
    {
        if (customerUserAccountId == Guid.Empty)
        {
            return Array.Empty<Guid>();
        }

        // IgnoreQueryFilters: capraz-tenant (tenant global filter'i atla), CustomerUserAccountId
        // ile daralt. Union -> tek SQL (UNION, distinct dahil).
        IQueryable<Guid> fromAppointments = dbContext.Appointments
            .IgnoreQueryFilters()
            .AsNoTracking()
            .Where(entity => entity.CustomerUserAccountId == customerUserAccountId)
            .Select(entity => entity.TenantId);

        IQueryable<Guid> fromRequests = dbContext.AppointmentRequests
            .IgnoreQueryFilters()
            .AsNoTracking()
            .Where(entity => entity.CustomerUserAccountId == customerUserAccountId)
            .Select(entity => entity.TenantId);

        return await fromAppointments.Union(fromRequests).ToListAsync(cancellationToken);
    }
}
