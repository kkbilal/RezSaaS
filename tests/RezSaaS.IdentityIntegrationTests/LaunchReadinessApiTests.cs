using System.Net;
using System.Net.Http.Json;
using System.Text;
using System.Text.Json;
using System.Text.RegularExpressions;
using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Identity;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using RezSaaS.Api.Configuration;
using RezSaaS.Modules.Identity.Domain;
using RezSaaS.Modules.Identity.Infrastructure.Email;

namespace RezSaaS.IdentityIntegrationTests;

public sealed partial class LaunchReadinessApiTests : IClassFixture<IdentityApiFixture>
{
    private const string Password = "RezSaaS!Auth1234";
    private const string PublicWebOrigin = "https://web.rezsaas.test";

    private readonly IdentityApiFixture fixture;

    public LaunchReadinessApiTests(IdentityApiFixture fixture)
    {
        this.fixture = fixture;
    }

    [Fact]
    public async Task ConfirmationAndPasswordResetEmailsLinkToPublicWebPages()
    {
        string email = CreateEmail();
        HttpResponseMessage registration = await fixture.Client.PostAsJsonAsync(
            "/api/auth/register",
            new { email, password = Password });
        Assert.Equal(HttpStatusCode.OK, registration.StatusCode);

        DevelopmentSinkEmailMessage confirmation = GetLastMessage(email);
        Assert.DoesNotContain("&amp;", confirmation.Body, StringComparison.Ordinal);
        Assert.DoesNotContain("/api/auth/confirmEmail", confirmation.Body, StringComparison.Ordinal);
        Assert.Contains("doğrula", confirmation.Subject, StringComparison.Ordinal);
        string confirmationLink = ExtractLink(confirmation.Body, "/e-posta-dogrula?");
        Assert.Matches("^https://web\\.rezsaas\\.test/e-posta-dogrula\\?userId=[^&]+&code=[^&]+$", confirmationLink);

        // Frontend /e-posta-dogrula sayfasi ayni query'yi GET /api/auth/confirmEmail'e iletir.
        string confirmationQuery = confirmationLink[confirmationLink.IndexOf('?', StringComparison.Ordinal)..];
        HttpResponseMessage confirmResponse =
            await fixture.Client.GetAsync("/api/auth/confirmEmail" + confirmationQuery);
        Assert.Equal(HttpStatusCode.OK, confirmResponse.StatusCode);

        HttpResponseMessage forgot = await fixture.Client.PostAsJsonAsync(
            "/api/auth/forgotPassword",
            new { email });
        Assert.Equal(HttpStatusCode.OK, forgot.StatusCode);

        DevelopmentSinkEmailMessage reset = GetLastMessage(email);
        Assert.Contains("Şifreni sıfırla", reset.Subject, StringComparison.Ordinal);
        string resetLink = ExtractLink(reset.Body, "/sifre-sifirla?");
        Assert.StartsWith(PublicWebOrigin + "/sifre-sifirla?email=", resetLink, StringComparison.Ordinal);

        Dictionary<string, string> resetQuery = ParseQuery(resetLink);
        Assert.Equal(email, resetQuery["email"]);
        HttpResponseMessage resetResponse = await fixture.Client.PostAsJsonAsync(
            "/api/auth/resetPassword",
            new
            {
                email = resetQuery["email"],
                resetCode = resetQuery["code"],
                newPassword = "RezSaaS!Reset5678",
            });
        Assert.Equal(HttpStatusCode.OK, resetResponse.StatusCode);
    }

    [Fact]
    public async Task LogoutEndsCookieSessionAndRequiresAuthenticationAndOrigin()
    {
        string email = CreateEmail();
        using HttpClient client = fixture.CreateClient();
        Assert.Equal(
            HttpStatusCode.OK,
            (await client.PostAsJsonAsync("/api/auth/register", new { email, password = Password })).StatusCode);

        HttpResponseMessage login = await client.PostAsJsonAsync(
            "/api/auth/login?useCookies=true",
            new { email, password = Password });
        Assert.Equal(HttpStatusCode.OK, login.StatusCode);
        string authCookie = Assert.Single(
            login.Headers.GetValues("Set-Cookie"),
            value => value.StartsWith(".AspNetCore.Identity.Application=", StringComparison.Ordinal));
        Assert.Contains("httponly", authCookie, StringComparison.OrdinalIgnoreCase);
        Assert.Contains("samesite=lax", authCookie, StringComparison.OrdinalIgnoreCase);

        Assert.Equal(HttpStatusCode.OK, (await client.GetAsync("/api/session/bootstrap")).StatusCode);

        using HttpRequestMessage noOriginLogout = new(HttpMethod.Post, "/api/auth/logout");
        using HttpClient noOriginClient = fixture.CreateClient();
        noOriginClient.DefaultRequestHeaders.Remove("Origin");
        Assert.Equal(HttpStatusCode.Forbidden, (await noOriginClient.SendAsync(noOriginLogout)).StatusCode);

        HttpResponseMessage logout = await client.PostAsync("/api/auth/logout", content: null);
        Assert.Equal(HttpStatusCode.NoContent, logout.StatusCode);
        Assert.Contains(
            logout.Headers.GetValues("Set-Cookie"),
            value => value.StartsWith("RezSaaS.StepUp=;", StringComparison.Ordinal));

        Assert.Equal(HttpStatusCode.Unauthorized, (await client.GetAsync("/api/session/bootstrap")).StatusCode);
        Assert.Equal(
            HttpStatusCode.Unauthorized,
            (await client.PostAsync("/api/auth/logout", content: null)).StatusCode);
    }

    [Fact]
    public async Task MalformedJsonBodyReturnsProblemDetailsWithErrorCode()
    {
        using StringContent content = new("{\"email\": ", Encoding.UTF8, "application/json");
        HttpResponseMessage response = await fixture.Client.PostAsync("/api/auth/login", content);

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        using JsonDocument body = JsonDocument.Parse(await response.Content.ReadAsStringAsync());
        Assert.Equal("INVALID_REQUEST_BODY", body.RootElement.GetProperty("errorCode").GetString());
    }

    [Fact]
    public async Task AuthEndpointsRejectNullAndOverLongCredentialsWith400()
    {
        HttpResponseMessage nullLogin = await fixture.Client.PostAsJsonAsync(
            "/api/auth/login",
            new { email = (string?)null, password = (string?)null });
        await AssertAuthInvalidRequestAsync(nullLogin);

        HttpResponseMessage nullForgot = await fixture.Client.PostAsJsonAsync(
            "/api/auth/forgotPassword",
            new { email = (string?)null });
        await AssertAuthInvalidRequestAsync(nullForgot);

        HttpResponseMessage longEmail = await fixture.Client.PostAsJsonAsync(
            "/api/auth/register",
            new { email = new string('a', 300) + "@example.test", password = Password });
        await AssertAuthInvalidRequestAsync(longEmail);

        HttpResponseMessage longPassword = await fixture.Client.PostAsJsonAsync(
            "/api/auth/register",
            new { email = CreateEmail(), password = "Aa1!" + new string('x', 200) });
        await AssertAuthInvalidRequestAsync(longPassword);
    }

    [Fact]
    public async Task ConfirmEmailRejectsMalformedLinksWith400()
    {
        HttpResponseMessage nonGuidUserId = await fixture.Client.GetAsync(
            "/api/auth/confirmEmail?userId=x&code=y");
        await AssertAuthInvalidRequestAsync(nonGuidUserId);

        // Eksik/bos zorunlu query parametresi minimal API binding'inde (filtreden once) 400 doner.
        HttpResponseMessage missingCode = await fixture.Client.GetAsync(
            $"/api/auth/confirmEmail?userId={Guid.NewGuid()}");
        Assert.Equal(HttpStatusCode.BadRequest, missingCode.StatusCode);

        HttpResponseMessage emptyCode = await fixture.Client.GetAsync(
            $"/api/auth/confirmEmail?userId={Guid.NewGuid()}&code=");
        Assert.Equal(HttpStatusCode.BadRequest, emptyCode.StatusCode);

        HttpResponseMessage blankCode = await fixture.Client.GetAsync(
            $"/api/auth/confirmEmail?userId={Guid.NewGuid()}&code=%20");
        await AssertAuthInvalidRequestAsync(blankCode);

        HttpResponseMessage longCode = await fixture.Client.GetAsync(
            $"/api/auth/confirmEmail?userId={Guid.NewGuid()}&code={new string('a', 2049)}");
        await AssertAuthInvalidRequestAsync(longCode);
    }

    [Fact]
    public async Task PlatformAdminCanProvisionTenantAndAddMembershipByEmail()
    {
        string ownerEmail = CreateEmail();
        string managerEmail = CreateEmail();
        string suspendedEmail = CreateEmail();
        await RegisterAsync(ownerEmail);
        await RegisterAsync(managerEmail);
        await RegisterAsync(suspendedEmail);
        await fixture.SuspendUserAsync(suspendedEmail);
        Guid ownerUserAccountId = await fixture.GetUserAccountIdAsync(ownerEmail);
        Guid managerUserAccountId = await fixture.GetUserAccountIdAsync(managerEmail);

        using HttpClient adminClient = fixture.CreatePlatformAdminStepUpClient(Guid.CreateVersion7());
        string slug = $"tenant-{Guid.NewGuid():N}"[..18];

        HttpResponseMessage both = await adminClient.PostAsJsonAsync(
            "/api/admin/tenants",
            new { slug, displayName = "E-posta Salon", categoryKey = "hair", ownerUserAccountId, ownerEmail });
        await AssertErrorCodeAsync(both, HttpStatusCode.BadRequest, "ADMIN_TENANT_PROVISIONING_INVALID");

        HttpResponseMessage neither = await adminClient.PostAsJsonAsync(
            "/api/admin/tenants",
            new { slug, displayName = "E-posta Salon", categoryKey = "hair" });
        await AssertErrorCodeAsync(neither, HttpStatusCode.BadRequest, "ADMIN_TENANT_PROVISIONING_INVALID");

        HttpResponseMessage unknown = await adminClient.PostAsJsonAsync(
            "/api/admin/tenants",
            new { slug, displayName = "E-posta Salon", categoryKey = "hair", ownerEmail = CreateEmail() });
        await AssertErrorCodeAsync(unknown, HttpStatusCode.NotFound, "OWNER_ACCOUNT_NOT_FOUND");

        HttpResponseMessage suspended = await adminClient.PostAsJsonAsync(
            "/api/admin/tenants",
            new { slug, displayName = "E-posta Salon", categoryKey = "hair", ownerEmail = suspendedEmail });
        await AssertErrorCodeAsync(suspended, HttpStatusCode.NotFound, "OWNER_ACCOUNT_NOT_FOUND");

        HttpResponseMessage created = await adminClient.PostAsJsonAsync(
            "/api/admin/tenants",
            new
            {
                slug,
                displayName = "E-posta Salon",
                categoryKey = "hair",
                ownerEmail = "  " + ownerEmail.ToUpperInvariant() + " ",
            });
        Assert.Equal(HttpStatusCode.Created, created.StatusCode);
        string createdJson = await created.Content.ReadAsStringAsync();
        Assert.DoesNotContain(ownerEmail, createdJson, StringComparison.OrdinalIgnoreCase);
        using JsonDocument createdBody = JsonDocument.Parse(createdJson);
        Guid tenantId = createdBody.RootElement.GetProperty("tenantId").GetGuid();
        Assert.Equal(ownerUserAccountId, createdBody.RootElement.GetProperty("ownerUserAccountId").GetGuid());
        Assert.StartsWith("i***@", createdBody.RootElement.GetProperty("ownerMaskedEmail").GetString(), StringComparison.Ordinal);
        Assert.True(await fixture.HasBusinessOwnerMembershipAsync(tenantId, ownerUserAccountId));

        HttpResponseMessage unknownMember = await adminClient.PostAsJsonAsync(
            $"/api/admin/tenants/{tenantId}/memberships",
            new { role = "BusinessOwner", userEmail = CreateEmail() });
        await AssertErrorCodeAsync(unknownMember, HttpStatusCode.NotFound, "USER_ACCOUNT_NOT_FOUND");

        HttpResponseMessage bothMember = await adminClient.PostAsJsonAsync(
            $"/api/admin/tenants/{tenantId}/memberships",
            new { role = "BusinessOwner", userEmail = managerEmail, userAccountId = managerUserAccountId });
        await AssertErrorCodeAsync(bothMember, HttpStatusCode.BadRequest, "ADMIN_TENANT_MEMBERSHIP_INVALID_USER");

        HttpResponseMessage member = await adminClient.PostAsJsonAsync(
            $"/api/admin/tenants/{tenantId}/memberships",
            new { role = "BusinessOwner", userEmail = managerEmail });
        Assert.Equal(HttpStatusCode.Created, member.StatusCode);
        using JsonDocument memberBody = JsonDocument.Parse(await member.Content.ReadAsStringAsync());
        Assert.Equal(managerUserAccountId, memberBody.RootElement.GetProperty("userAccountId").GetGuid());
    }

    [Fact]
    public void UtcConverterNormalizesOffsetsAndRejectsMissingOffset()
    {
        JsonSerializerOptions options = new();
        options.Converters.Add(new UtcDateTimeOffsetJsonConverter());

        DateTimeOffset value = JsonSerializer.Deserialize<DateTimeOffset>("\"2026-12-15T10:00:00+03:00\"", options);
        Assert.Equal(TimeSpan.Zero, value.Offset);
        Assert.Equal(new DateTimeOffset(2026, 12, 15, 7, 0, 0, TimeSpan.Zero), value);

        DateTimeOffset? nullable = JsonSerializer.Deserialize<DateTimeOffset?>("\"2026-12-15T10:00:00-05:00\"", options);
        Assert.Equal(TimeSpan.Zero, nullable!.Value.Offset);

        Assert.Throws<JsonException>(
            () => JsonSerializer.Deserialize<DateTimeOffset>("\"2026-12-15T10:00:00\"", options));
    }

    [Fact]
    public void ProductionReadinessRejectsUnsafeConfigurationAndAcceptsLaunchConfiguration()
    {
        IConfiguration unsafeConfiguration = new ConfigurationBuilder()
            .AddInMemoryCollection(
                new Dictionary<string, string?>
                {
                    ["Identity:DeliveryMode"] = "DevelopmentSink",
                    ["Identity:MfaEnabled"] = "false",
                    ["Identity:RequireConfirmedEmail"] = "false",
                })
            .Build();

        InvalidOperationException exception = Assert.Throws<InvalidOperationException>(
            () => ProductionReadinessValidator.Validate(unsafeConfiguration));
        Assert.Contains("AllowedOrigins", exception.Message, StringComparison.Ordinal);
        Assert.Contains("Identity:DeliveryMode", exception.Message, StringComparison.Ordinal);
        Assert.Contains("Identity:RequireConfirmedEmail", exception.Message, StringComparison.Ordinal);
        Assert.Contains("Identity:PublicWebOrigin", exception.Message, StringComparison.Ordinal);
        Assert.Contains("Identity:MfaEnabled", exception.Message, StringComparison.Ordinal);
        Assert.Contains("Security:ForwardedHeaders", exception.Message, StringComparison.Ordinal);

        IConfiguration launchConfiguration = new ConfigurationBuilder()
            .AddInMemoryCollection(
                new Dictionary<string, string?>
                {
                    ["Security:UnsafeRequestOrigins:AllowedOrigins:0"] = "https://rezsaas.example",
                    ["Security:ForwardedHeaders:KnownNetworks:0"] = "10.0.0.0/8",
                    ["Identity:DeliveryMode"] = "Smtp",
                    ["Identity:MfaEnabled"] = "true",
                    ["Identity:RequireConfirmedEmail"] = "true",
                    ["Identity:PublicWebOrigin"] = "https://rezsaas.example",
                })
            .Build();

        ProductionReadinessValidator.Validate(launchConfiguration);
    }

    [Fact]
    public void ForwardedHeadersTrustOnlyConfiguredProxies()
    {
        ForwardedHeadersOptions defaults = new();
        new ForwardedHeadersSecurityOptions().Apply(defaults);
        Assert.NotEmpty(defaults.KnownProxies);

        ForwardedHeadersOptions configured = new();
        new ForwardedHeadersSecurityOptions
        {
            KnownProxies = ["10.1.2.3"],
            KnownNetworks = ["172.16.0.0/12"],
            ForwardLimit = 2,
        }.Apply(configured);

        Assert.Equal(IPAddress.Parse("10.1.2.3"), Assert.Single(configured.KnownProxies));
        Assert.Single(configured.KnownIPNetworks);
        Assert.Equal(2, configured.ForwardLimit);
        Assert.Throws<InvalidOperationException>(
            () => new ForwardedHeadersSecurityOptions { KnownNetworks = ["not-a-network"] }
                .Apply(new ForwardedHeadersOptions()));
    }

    private async Task RegisterAsync(string email)
    {
        HttpResponseMessage registration = await fixture.Client.PostAsJsonAsync(
            "/api/auth/register",
            new { email, password = Password });
        Assert.Equal(HttpStatusCode.OK, registration.StatusCode);
    }

    private DevelopmentSinkEmailMessage GetLastMessage(string email)
    {
        DevelopmentSinkEmailSender sink = Assert.IsType<DevelopmentSinkEmailSender>(
            fixture.Services.GetRequiredService<IEmailSender<UserAccount>>());

        return sink.RetainedMessages.Last(message =>
            string.Equals(message.To, email, StringComparison.OrdinalIgnoreCase));
    }

    private static string ExtractLink(string body, string pathAndQueryStart)
    {
        Match match = LinkPattern().Match(body);
        Assert.True(match.Success);
        Assert.Contains(pathAndQueryStart, match.Value, StringComparison.Ordinal);

        return match.Value;
    }

    private static Dictionary<string, string> ParseQuery(string link)
    {
        string query = link[(link.IndexOf('?', StringComparison.Ordinal) + 1)..];

        return query
            .Split('&')
            .Select(pair => pair.Split('=', 2))
            .ToDictionary(
                pair => pair[0],
                pair => Uri.UnescapeDataString(pair[1]),
                StringComparer.Ordinal);
    }

    private static async Task AssertAuthInvalidRequestAsync(HttpResponseMessage response)
    {
        await AssertErrorCodeAsync(response, HttpStatusCode.BadRequest, "AUTH_INVALID_REQUEST");
    }

    private static async Task AssertErrorCodeAsync(
        HttpResponseMessage response,
        HttpStatusCode expectedStatusCode,
        string expectedErrorCode)
    {
        Assert.Equal(expectedStatusCode, response.StatusCode);
        using JsonDocument body = JsonDocument.Parse(await response.Content.ReadAsStringAsync());
        Assert.Equal(expectedErrorCode, body.RootElement.GetProperty("errorCode").GetString());
    }

    private static string CreateEmail()
    {
        return $"identity-launch-{Guid.NewGuid():N}@example.test";
    }

    [GeneratedRegex(@"https://web\.rezsaas\.test/\S+")]
    private static partial Regex LinkPattern();
}
