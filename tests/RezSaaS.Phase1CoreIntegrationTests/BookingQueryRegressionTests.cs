using System.Globalization;
using Microsoft.EntityFrameworkCore;
using Npgsql;
using RezSaaS.BuildingBlocks.Paging;
using RezSaaS.BuildingBlocks.Tenancy;
using RezSaaS.Modules.Booking.Application;
using RezSaaS.Modules.Booking.Domain;
using RezSaaS.Modules.Booking.Infrastructure.Persistence;

namespace RezSaaS.Phase1CoreIntegrationTests;

// QA regresyonlari (booking query):
// API-01 isletme talep kutusu: PendingApproval once (en yakin sona erme), kalanlar en yeni once.
// API-07 musteri gecmisi status filtresi fail-closed.
// API-08 musteri gecmisi toplam/pencere tutarliligi.
// RTA-06 offset'li DateTimeOffset filtreleri UTC'ye normalize edilir.
public sealed class BookingQueryRegressionTests : IAsyncLifetime
{
    private static readonly TimeSpan ResponseBuffer = TimeSpan.FromHours(2);

    private readonly string databaseName = $"rezsaas_bq_tests_{Guid.NewGuid():N}";
    private readonly Guid tenantId = Guid.CreateVersion7();
    private readonly Guid branchId = Guid.CreateVersion7();
    private readonly DateTimeOffset baseTime = new(2026, 3, 1, 9, 0, 0, TimeSpan.Zero);

    public async Task InitializeAsync()
    {
        await using (NpgsqlConnection connection = new(GetAdminConnectionString()))
        {
            await connection.OpenAsync();
            await using NpgsqlCommand command = connection.CreateCommand();
            command.CommandText = $"CREATE DATABASE {QuoteIdentifier(databaseName)}";
            await command.ExecuteNonQueryAsync();
        }

        await using BookingDbContext dbContext = new(CreateOptions());
        await dbContext.Database.MigrateAsync();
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
    public async Task BusinessInboxWithoutStatusListsPendingFirstBySoonestExpiryThenRestNewestFirst()
    {
        Guid customer = Guid.CreateVersion7();
        // Eski, kapali talepler (eski ASC siralamada ilk sayfayi dolduruyordu).
        AppointmentRequest oldDeclined = await SeedRequestAsync(
            customer, baseTime.AddDays(1), baseTime, request => request.Decline());
        AppointmentRequest newerDeclined = await SeedRequestAsync(
            customer, baseTime.AddDays(2), baseTime.AddHours(1), request => request.Decline());
        // Bekleyenler: uzak baslangic (24h TTL) vs yakin baslangic (buffer nedeniyle erken sona erme).
        AppointmentRequest farPending = await SeedRequestAsync(
            customer, baseTime.AddDays(10), baseTime.AddHours(2));
        AppointmentRequest nearPending = await SeedRequestAsync(
            customer, baseTime.AddHours(8), baseTime.AddHours(3));

        PagedResult<BusinessAppointmentRequestListItemView> page = await CreateBusinessQueryService()
            .GetAsync(new BusinessAppointmentRequestQuery(null, null, null, null, 1, 3));

        Assert.Equal(4, page.TotalCount);
        Assert.True(page.HasMore);
        Assert.Equal(
            [nearPending.Id, farPending.Id, newerDeclined.Id],
            page.Items.Select(entity => entity.Id).ToArray());

        PagedResult<BusinessAppointmentRequestListItemView> secondPage = await CreateBusinessQueryService()
            .GetAsync(new BusinessAppointmentRequestQuery(null, null, null, null, 2, 3));
        Assert.Equal([oldDeclined.Id], secondPage.Items.Select(entity => entity.Id).ToArray());
        Assert.False(secondPage.HasMore);
    }

    [Fact]
    public async Task BusinessInboxPendingFilterOrdersBySoonestExpiryAndAcceptsOffsetFilters()
    {
        Guid customer = Guid.CreateVersion7();
        AppointmentRequest farPending = await SeedRequestAsync(
            customer, baseTime.AddDays(10), baseTime);
        AppointmentRequest nearPending = await SeedRequestAsync(
            customer, baseTime.AddHours(8), baseTime.AddHours(1));
        await SeedRequestAsync(customer, baseTime.AddDays(3), baseTime, request => request.Decline());

        PagedResult<BusinessAppointmentRequestListItemView> pending = await CreateBusinessQueryService()
            .GetAsync(new BusinessAppointmentRequestQuery(
                null,
                "PendingApproval",
                // RTA-06: +03:00 offset'li deger 500 yerine UTC'ye normalize edilmeli.
                baseTime.ToOffset(TimeSpan.FromHours(3)),
                baseTime.AddDays(30).ToOffset(TimeSpan.FromHours(3)),
                1,
                20));

        Assert.Equal(2, pending.TotalCount);
        Assert.Equal(
            [nearPending.Id, farPending.Id],
            pending.Items.Select(entity => entity.Id).ToArray());
    }

    [Fact]
    public async Task BusinessInboxUnknownStatusFailsClosed()
    {
        await SeedRequestAsync(Guid.CreateVersion7(), baseTime.AddDays(1), baseTime);

        PagedResult<BusinessAppointmentRequestListItemView> result = await CreateBusinessQueryService()
            .GetAsync(new BusinessAppointmentRequestQuery(null, "Completed", null, null, 1, 20));

        Assert.Empty(result.Items);
        Assert.Equal(0, result.TotalCount);
    }

    [Fact]
    public async Task CustomerRequestQueryFailsClosedForAppointmentOnlyStatus()
    {
        Guid customer = Guid.CreateVersion7();
        await SeedRequestAsync(customer, baseTime.AddDays(1), baseTime);
        await SeedRequestAsync(customer, baseTime.AddDays(2), baseTime, request => request.Decline());
        CustomerAppointmentRequestQueryService service = CreateCustomerRequestQueryService();

        IReadOnlyCollection<CustomerAppointmentRequestView> completed =
            await service.GetOwnAsync(customer, [branchId], "Completed");
        IReadOnlyCollection<CustomerAppointmentRequestView> declined =
            await service.GetOwnAsync(customer, [branchId], "Declined");
        (IReadOnlyCollection<CustomerAppointmentRequestView> windowItems, int windowCount) =
            await service.GetOwnHistoryWindowAsync(customer, [branchId], "Confirmed", 20);

        Assert.Empty(completed);
        Assert.Single(declined);
        Assert.Empty(windowItems);
        Assert.Equal(0, windowCount);
    }

    [Fact]
    public async Task CustomerHistoryWindowExcludesConvertedRequestsAndCountsWhatCanBePaged()
    {
        Guid customer = Guid.CreateVersion7();
        const int approvedCount = 25;

        for (int index = 0; index < approvedCount; index++)
        {
            DateTimeOffset start = baseTime.AddDays(index + 1);
            AppointmentRequest request = await SeedRequestAsync(
                customer, start, baseTime, entity => entity.Approve());
            await SeedAppointmentAsync(customer, request.Id, start);
        }

        AppointmentRequest pending = await SeedRequestAsync(customer, baseTime.AddDays(40), baseTime);

        (IReadOnlyCollection<CustomerAppointmentRequestView> requests, int requestCount) =
            await CreateCustomerRequestQueryService()
                .GetOwnHistoryWindowAsync(customer, [branchId], null, 40);
        (IReadOnlyCollection<CustomerConfirmedAppointmentView> appointments, int appointmentCount) =
            await CreateConfirmedAppointmentQueryService()
                .GetOwnHistoryWindowAsync(customer, [branchId], null, 20);

        // Randevuya donusmus talepler gecmiste randevu olarak gorunur; talep kaynagi onlari saymaz.
        Assert.Equal(1, requestCount);
        Assert.Equal(pending.Id, requests.Single().Id);
        // Toplam pencere boyutundan bagimsiz: 25 randevunun hepsi sayfalanabilir.
        Assert.Equal(approvedCount, appointmentCount);
        Assert.Equal(20, appointments.Count);
        Assert.Equal(
            appointments.OrderByDescending(entity => entity.StartUtc).Select(entity => entity.Id),
            appointments.Select(entity => entity.Id));
    }

    [Fact]
    public async Task CustomerHistoryWindowWithRequestStatusKeepsApprovedRequests()
    {
        Guid customer = Guid.CreateVersion7();
        DateTimeOffset start = baseTime.AddDays(3);
        AppointmentRequest approved = await SeedRequestAsync(
            customer, start, baseTime, entity => entity.Approve());
        await SeedAppointmentAsync(customer, approved.Id, start);

        (IReadOnlyCollection<CustomerAppointmentRequestView> requests, int requestCount) =
            await CreateCustomerRequestQueryService()
                .GetOwnHistoryWindowAsync(customer, [branchId], "Approved", 20);
        (IReadOnlyCollection<CustomerConfirmedAppointmentView> appointments, int appointmentCount) =
            await CreateConfirmedAppointmentQueryService()
                .GetOwnHistoryWindowAsync(customer, [branchId], "Approved", 20);

        Assert.Equal(1, requestCount);
        Assert.Equal(approved.Id, requests.Single().Id);
        Assert.Empty(appointments);
        Assert.Equal(0, appointmentCount);
    }

    private async Task<AppointmentRequest> SeedRequestAsync(
        Guid customerUserAccountId,
        DateTimeOffset startUtc,
        DateTimeOffset createdAtUtc,
        Action<AppointmentRequest>? mutate = null)
    {
        AppointmentRequest request = AppointmentRequest.Create(
            tenantId,
            customerUserAccountId,
            branchId,
            Guid.CreateVersion7(),
            Guid.CreateVersion7(),
            startUtc,
            startUtc.AddMinutes(45),
            createdAtUtc,
            ResponseBuffer);
        request.AddLine(Guid.CreateVersion7(), "Saç Kesimi", 45, 750, "TRY");
        mutate?.Invoke(request);

        await using BookingDbContext dbContext = CreateTenantDbContext();
        dbContext.AppointmentRequests.Add(request);
        await dbContext.SaveChangesAsync();
        return request;
    }

    private async Task SeedAppointmentAsync(
        Guid customerUserAccountId,
        Guid appointmentRequestId,
        DateTimeOffset startUtc)
    {
        Appointment appointment = Appointment.CreateConfirmed(
            tenantId,
            appointmentRequestId,
            customerUserAccountId,
            branchId,
            Guid.CreateVersion7(),
            Guid.CreateVersion7(),
            startUtc,
            startUtc.AddMinutes(45),
            baseTime);
        appointment.AddLine(Guid.CreateVersion7(), "Saç Kesimi", 45, 750, "TRY");

        await using BookingDbContext dbContext = CreateTenantDbContext();
        dbContext.Appointments.Add(appointment);
        await dbContext.SaveChangesAsync();
    }

    private BusinessAppointmentRequestQueryService CreateBusinessQueryService()
    {
        TenantContextAccessor accessor = new() { TenantId = tenantId };
        return new BusinessAppointmentRequestQueryService(
            new BookingDbContext(CreateOptions(), accessor),
            accessor);
    }

    private CustomerAppointmentRequestQueryService CreateCustomerRequestQueryService()
    {
        TenantContextAccessor accessor = new() { TenantId = tenantId };
        return new CustomerAppointmentRequestQueryService(
            new BookingDbContext(CreateOptions(), accessor),
            accessor);
    }

    private ConfirmedAppointmentQueryService CreateConfirmedAppointmentQueryService()
    {
        TenantContextAccessor accessor = new() { TenantId = tenantId };
        return new ConfirmedAppointmentQueryService(
            new BookingDbContext(CreateOptions(), accessor),
            accessor);
    }

    private BookingDbContext CreateTenantDbContext()
    {
        return new BookingDbContext(CreateOptions(), new TenantContextAccessor { TenantId = tenantId });
    }

    private DbContextOptions<BookingDbContext> CreateOptions()
    {
        NpgsqlConnectionStringBuilder builder = new(GetAdminConnectionString())
        {
            Database = databaseName,
        };

        return new DbContextOptionsBuilder<BookingDbContext>()
            .UseNpgsql(builder.ConnectionString)
            .Options;
    }

    private static string GetAdminConnectionString()
    {
        string? fromEnvironment = Environment.GetEnvironmentVariable("REZSAAS_TEST_POSTGRES_CONNECTION_STRING");

        if (!string.IsNullOrWhiteSpace(fromEnvironment))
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

            if (parts.Length == 2 && !string.IsNullOrWhiteSpace(parts[0]))
            {
                values[parts[0].Trim()] = parts[1].Trim().Trim('"', '\'');
            }
        }

        NpgsqlConnectionStringBuilder builder = new()
        {
            Host = values["REZSAAS_POSTGRES_HOST"],
            Port = int.Parse(values["REZSAAS_POSTGRES_PORT"], CultureInfo.InvariantCulture),
            Database = "postgres",
            Username = values["REZSAAS_POSTGRES_USER"],
            Password = values["REZSAAS_POSTGRES_PASSWORD"],
        };

        return builder.ConnectionString;
    }

    private static string QuoteIdentifier(string identifier)
    {
        using NpgsqlCommandBuilder builder = new();
        return builder.QuoteIdentifier(identifier);
    }
}
