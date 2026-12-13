using Microsoft.EntityFrameworkCore;
using RezSaaS.BuildingBlocks.Paging;
using RezSaaS.BuildingBlocks.Tenancy;
using RezSaaS.Modules.Booking.Domain;
using RezSaaS.Modules.Booking.Infrastructure.Persistence;

namespace RezSaaS.Modules.Booking.Application;

public sealed class BusinessAppointmentRequestQueryService
{
    private readonly BookingDbContext dbContext;
    private readonly ITenantContextAccessor tenantContextAccessor;

    public BusinessAppointmentRequestQueryService(
        BookingDbContext dbContext,
        ITenantContextAccessor tenantContextAccessor)
    {
        this.dbContext = dbContext;
        this.tenantContextAccessor = tenantContextAccessor;
    }

    public async Task<IReadOnlyCollection<BusinessAppointmentRequestListItemView>> GetPendingAsync(
        Guid? branchId,
        int take = 50,
        CancellationToken cancellationToken = default)
    {
        // Bekleyen kuyrugun ilk `take` kaydi (sayfa 1). Sayfalama disi tuketiciler (dashboard
        // rozeti, /pending) icin GetAsync'in ilk sayfasini doner.
        PagedResult<BusinessAppointmentRequestListItemView> paged = await GetAsync(
            new BusinessAppointmentRequestQuery(
                branchId,
                AppointmentRequestStatus.PendingApproval.ToString(),
                FromUtc: null,
                ToUtc: null,
                Page: 1,
                PageSize: take),
            cancellationToken);
        return paged.Items;
    }

    public async Task<PagedResult<BusinessAppointmentRequestListItemView>> GetAsync(
        BusinessAppointmentRequestQuery requestQuery,
        CancellationToken cancellationToken = default)
    {
        (int page, int pageSize, int skip) = PageRequest.Normalize(
            requestQuery.Page,
            requestQuery.PageSize);

        if (tenantContextAccessor.TenantId is null)
        {
            return new PagedResult<BusinessAppointmentRequestListItemView>([], 0, page, pageSize);
        }

        IQueryable<AppointmentRequest> query = dbContext.AppointmentRequests
            .AsNoTracking()
            .Include(entity => entity.Lines)
            .AsQueryable();

        if (requestQuery.BranchId is not null)
        {
            query = query.Where(entity => entity.BranchId == requestQuery.BranchId);
        }

        bool hasStatusFilter = !string.IsNullOrWhiteSpace(requestQuery.Status);
        AppointmentRequestStatus parsedStatus = default;
        if (hasStatusFilter && !AppointmentRequestStatusFilter.TryParse(requestQuery.Status, out parsedStatus))
        {
            // Fail-closed: taninmayan status filtresi tum kayitlari dondurmez.
            return new PagedResult<BusinessAppointmentRequestListItemView>([], 0, page, pageSize);
        }

        if (hasStatusFilter)
        {
            query = query.Where(entity => entity.Status == parsedStatus);
        }

        if (requestQuery.FromUtc is not null)
        {
            DateTimeOffset fromUtc = requestQuery.FromUtc.Value.ToUniversalTime();
            query = query.Where(entity => entity.RequestedStartUtc >= fromUtc);
        }

        if (requestQuery.ToUtc is not null)
        {
            DateTimeOffset toUtc = requestQuery.ToUtc.Value.ToUniversalTime();
            query = query.Where(entity => entity.RequestedStartUtc < toUtc);
        }

        int totalCount = await query.CountAsync(cancellationToken);

        List<AppointmentRequest> requests = await ApplyInboxOrdering(query, hasStatusFilter, parsedStatus)
            .Skip(skip)
            .Take(pageSize)
            .ToListAsync(cancellationToken);

        return new PagedResult<BusinessAppointmentRequestListItemView>(
            requests.Select(ToListItemView).ToArray(),
            totalCount,
            page,
            pageSize);
    }

    // Gelen kutusu sirasi: PendingApproval talepler once (en yakin sona erme, sonra en erken
    // baslangic), kalanlar en yeni once. Id tie-break sayfa sinirlarinda kaymayi engeller.
    private static IOrderedQueryable<AppointmentRequest> ApplyInboxOrdering(
        IQueryable<AppointmentRequest> query,
        bool hasStatusFilter,
        AppointmentRequestStatus status)
    {
        if (hasStatusFilter)
        {
            return status == AppointmentRequestStatus.PendingApproval
                ? query
                    .OrderBy(entity => entity.ExpiresAtUtc)
                    .ThenBy(entity => entity.RequestedStartUtc)
                    .ThenBy(entity => entity.Id)
                : query
                    .OrderByDescending(entity => entity.CreatedAtUtc)
                    .ThenBy(entity => entity.Id);
        }

        return query
            .OrderBy(entity => entity.Status == AppointmentRequestStatus.PendingApproval ? 0 : 1)
            .ThenBy(entity => entity.Status == AppointmentRequestStatus.PendingApproval
                ? (DateTimeOffset?)entity.ExpiresAtUtc
                : null)
            .ThenBy(entity => entity.Status == AppointmentRequestStatus.PendingApproval
                ? (DateTimeOffset?)entity.RequestedStartUtc
                : null)
            .ThenByDescending(entity => entity.CreatedAtUtc)
            .ThenBy(entity => entity.Id);
    }

    public async Task<BusinessAppointmentRequestListItemView?> GetByIdAsync(
        Guid appointmentRequestId,
        CancellationToken cancellationToken = default)
    {
        if (tenantContextAccessor.TenantId is null || appointmentRequestId == Guid.Empty)
        {
            return null;
        }

        AppointmentRequest? request = await dbContext.AppointmentRequests
            .AsNoTracking()
            .Include(entity => entity.Lines)
            .SingleOrDefaultAsync(
                entity => entity.Id == appointmentRequestId,
                cancellationToken);

        return request is null ? null : ToListItemView(request);
    }

    public async Task<BusinessAppointmentRequestAuthorizationContext?> GetAuthorizationContextAsync(
        Guid appointmentRequestId,
        CancellationToken cancellationToken = default)
    {
        if (tenantContextAccessor.TenantId is null)
        {
            return null;
        }

        return await dbContext.AppointmentRequests
            .AsNoTracking()
            .Where(entity => entity.Id == appointmentRequestId)
            .Select(entity => new BusinessAppointmentRequestAuthorizationContext(
                entity.Id,
                entity.BranchId,
                entity.CustomerUserAccountId,
                entity.Status.ToString()))
            .SingleOrDefaultAsync(cancellationToken);
    }

    private static BusinessAppointmentRequestListItemView ToListItemView(AppointmentRequest request)
    {
        return new BusinessAppointmentRequestListItemView(
            request.Id,
            request.CustomerUserAccountId,
            request.BranchId,
            request.StaffMemberId,
            request.ResourceId,
            request.RequestedStartUtc,
            request.RequestedEndUtc,
            request.ExpiresAtUtc,
            request.Status.ToString(),
            request.Lines
                .Select(line => new BusinessAppointmentRequestLineView(
                    line.ServiceVariantId,
                    line.ServiceNameSnapshot,
                    line.DurationMinutes,
                    line.PriceAmount,
                    line.CurrencyCode))
                .ToArray());
    }
}
