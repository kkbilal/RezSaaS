using System.Security.Claims;
using System.Threading.RateLimiting;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Identity;
using Microsoft.AspNetCore.RateLimiting;
using Microsoft.AspNetCore.Routing;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Options;
using RezSaaS.BuildingBlocks.Identity;
using RezSaaS.BuildingBlocks.Modularity;
using RezSaaS.Modules.Identity.Application;
using RezSaaS.Modules.Identity.Configuration;
using RezSaaS.Modules.Identity.Domain;
using RezSaaS.Modules.Identity.Infrastructure.Email;
using RezSaaS.Modules.Identity.Infrastructure.Persistence;
using RezSaaS.Modules.Identity.Infrastructure.Security;

namespace RezSaaS.Modules.Identity;

public sealed class IdentityModule : ModuleBase
{
    private const string AuthenticationRateLimitPolicy = "identity-authentication";

    public override string Name => "Identity";

    public override void AddServices(IServiceCollection services, IConfiguration configuration)
    {
        string connectionString = configuration.GetConnectionString(IdentityDbContext.ConnectionStringName)
            ?? throw new InvalidOperationException(
                $"Connection string '{IdentityDbContext.ConnectionStringName}' is required.");
        IdentitySecurityOptions identityOptions =
            configuration.GetSection(IdentitySecurityOptions.SectionName)
                .Get<IdentitySecurityOptions>()
            ?? throw new InvalidOperationException(
                $"Configuration section '{IdentitySecurityOptions.SectionName}' is required.");

        identityOptions.Validate();
        IdentitySmtpEmailOptions smtpOptions =
            configuration.GetSection(IdentitySmtpEmailOptions.SectionName)
                .Get<IdentitySmtpEmailOptions>()
            ?? new IdentitySmtpEmailOptions();

        if (identityOptions.DeliveryMode == EmailDeliveryMode.Smtp)
        {
            smtpOptions.Validate();
        }

        services.AddDbContext<IdentityDbContext>(options => options.UseNpgsql(connectionString));
        // IdentitySecurityOptions'i DI'a kaydet (MfaEnabled'i okuyanlar icin, or.
        // SessionBootstrapComposer -> MFA kapaliyken step-up "satisfied" raporlar).
        services.Configure<IdentitySecurityOptions>(
            configuration.GetSection(IdentitySecurityOptions.SectionName));
        services.Configure<PlatformAdminBootstrapOptions>(
            configuration.GetSection(PlatformAdminBootstrapOptions.SectionName));
        services.AddOptions<StepUpSessionOptions>()
            .Bind(configuration.GetSection(StepUpSessionOptions.SectionName))
            .Validate(
                options =>
                {
                    try
                    {
                        options.Validate();
                        return true;
                    }
                    catch (InvalidOperationException)
                    {
                        return false;
                    }
                },
                "Step-up session options are invalid.")
            .ValidateOnStart();
        services.AddAuthorization(options =>
        {
            options.AddPolicy(
                AuthorizationPolicies.PlatformAdminOnly,
                policy => policy.RequireRole(PlatformRoleNames.Administrator));
            options.AddPolicy(
                AuthorizationPolicies.PlatformAdminWithStepUp,
                policy =>
                {
                    policy.RequireRole(PlatformRoleNames.Administrator);
                    // MFA KAPALI iken step-up SART DEGIL -> policy yalnizca rol ister. Kod kalir;
                    // "Identity:MfaEnabled": true ile step-up geri devreye girer.
                    if (identityOptions.MfaEnabled)
                    {
                        policy.AddRequirements(
                            new PlatformStepUpRequirement(StepUpSessionService.MethodMfa));
                    }
                });
            options.AddPolicy(
                AuthorizationPolicies.PlatformSupportOrAdmin,
                policy => policy.RequireRole(
                    PlatformRoleNames.Administrator,
                    PlatformRoleNames.Support));
        });
        services.AddRateLimiter(options =>
        {
            options.RejectionStatusCode = StatusCodes.Status429TooManyRequests;
            options.AddPolicy(AuthenticationRateLimitPolicy, httpContext =>
                RateLimitPartition.GetFixedWindowLimiter(
                    partitionKey: httpContext.Connection.RemoteIpAddress?.ToString() ?? "unknown",
                    factory: _ => new FixedWindowRateLimiterOptions
                    {
                        PermitLimit = identityOptions.AuthenticationPermitLimit,
                        QueueLimit = 0,
                        Window = TimeSpan.FromMinutes(identityOptions.AuthenticationWindowMinutes),
                    }));
        });

        services
            .AddIdentityApiEndpoints<UserAccount>(options =>
            {
                options.Lockout.AllowedForNewUsers = true;
                options.Lockout.DefaultLockoutTimeSpan = TimeSpan.FromMinutes(identityOptions.LockoutMinutes);
                options.Lockout.MaxFailedAccessAttempts = identityOptions.MaxFailedAccessAttempts;
                options.Password.RequiredLength = identityOptions.PasswordRequiredLength;
                options.Password.RequiredUniqueChars = identityOptions.PasswordRequiredUniqueChars;
                options.SignIn.RequireConfirmedEmail = identityOptions.RequireConfirmedEmail;
                options.User.RequireUniqueEmail = true;
            })
            .AddRoles<IdentityRole<Guid>>()
            .AddEntityFrameworkStores<IdentityDbContext>();

        services.AddScoped<SignInManager<UserAccount>, UserAccountSignInManager>();
        services.AddScoped<CustomerAccountLookupService>();
        services.AddScoped<UserAccountClosureService>();
        services.AddScoped<UserAccountExistenceService>();
        services.AddScoped<IUserAccountEmailLookup, UserAccountEmailLookupService>();
        services.AddScoped<UserTransactionalEmailService>();
        services.AddScoped<StepUpSessionService>();
        services.AddScoped<IAuthorizationHandler, PlatformStepUpAuthorizationHandler>();
        services.AddHttpContextAccessor();
        services.AddScoped<IPlatformAdminBootstrapService, PlatformAdminBootstrapService>();
        string publicWebOrigin = IdentityEmailContent.NormalizeOrigin(identityOptions.PublicWebOrigin);
        object emailSender = identityOptions.DeliveryMode switch
        {
            EmailDeliveryMode.DevelopmentSink => new DevelopmentSinkEmailSender(publicWebOrigin),
            EmailDeliveryMode.Smtp => new SmtpEmailSender(smtpOptions, publicWebOrigin),
            _ => new UnconfiguredEmailSender(),
        };
        services.AddSingleton((IEmailSender<UserAccount>)emailSender);
        services.AddSingleton((IUserTransactionalEmailSender)emailSender);
    }

    public override void MapEndpoints(IEndpointRouteBuilder endpoints)
    {
        RouteGroupBuilder authentication = endpoints
            .MapGroup("/api/auth")
            .RequireRateLimiting(AuthenticationRateLimitPolicy);

        // Null/bos/asiri uzun e-posta ve parola 500 yerine 400 ValidationProblem doner.
        authentication.AddEndpointFilter<IdentityRequestValidationFilter>();
        authentication.MapIdentityApi<UserAccount>();

        // Logout login rate-limit kovasini paylasmaz: ayni NAT arkasinda login limiti dolan
        // bir kullanici yine de oturumunu kapatabilmelidir. State-changing oldugu icin
        // global UnsafeRequestOriginMiddleware (Origin/Referer) kapisindan gecer.
        endpoints
            .MapPost("/api/auth/logout", LogoutAsync)
            .RequireAuthorization()
            .WithTags("Identity")
            .WithName("Logout")
            .Produces(StatusCodes.Status204NoContent)
            .Produces(StatusCodes.Status401Unauthorized);
    }

    private static async Task<IResult> LogoutAsync(
        HttpContext httpContext,
        SignInManager<UserAccount> signInManager,
        StepUpSessionService stepUpSessionService,
        IOptions<StepUpSessionOptions> stepUpOptions,
        CancellationToken cancellationToken)
    {
        string cookieName = stepUpOptions.Value.CookieName;
        string? rawUserAccountId = httpContext.User.FindFirstValue("sub")
            ?? httpContext.User.FindFirstValue(ClaimTypes.NameIdentifier);

        if (Guid.TryParse(rawUserAccountId, out Guid userAccountId)
            && httpContext.Request.Cookies.TryGetValue(cookieName, out string? stepUpToken))
        {
            await stepUpSessionService.RevokeAsync(userAccountId, stepUpToken, cancellationToken);
        }

        await signInManager.SignOutAsync();
        httpContext.Response.Cookies.Delete(
            cookieName,
            new CookieOptions
            {
                HttpOnly = true,
                IsEssential = true,
                Path = "/",
                SameSite = SameSiteMode.Strict,
                Secure = httpContext.Request.IsHttps,
            });

        return Results.NoContent();
    }
}
