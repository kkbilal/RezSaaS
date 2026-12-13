using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Identity.Data;

namespace RezSaaS.Modules.Identity.Infrastructure.Security;

/// <summary>
/// Guards the anonymous MapIdentityApi surface: null/empty or over-long e-mail and password
/// values are rejected with 400 before they reach UserManager (which would otherwise throw
/// ArgumentNullException or a DbUpdateException, or hash unbounded passwords). confirmEmail
/// links with a non-GUID userId or a missing/over-long code are rejected the same way.
/// Values are never echoed back or logged.
/// </summary>
public sealed class IdentityRequestValidationFilter : IEndpointFilter
{
    public const string ErrorCode = "AUTH_INVALID_REQUEST";
    public const int MaxEmailLength = 256;
    public const int MaxPasswordLength = 128;
    public const int MaxCodeLength = 2048;

    public async ValueTask<object?> InvokeAsync(
        EndpointFilterInvocationContext context,
        EndpointFilterDelegate next)
    {
        Dictionary<string, string[]> errors = new(StringComparer.Ordinal);

        if (IsConfirmEmailRequest(context.HttpContext.Request))
        {
            // Bozuk/kesilmis dogrulama linkleri Identity'nin Guid parse'inda 500 yerine 400 doner.
            ValidateConfirmEmailQuery(errors, context.HttpContext.Request.Query);
        }

        foreach (object? argument in context.Arguments)
        {
            switch (argument)
            {
                case RegisterRequest register:
                    RequireText(errors, "Email", register.Email, MaxEmailLength);
                    RequireText(errors, "Password", register.Password, MaxPasswordLength);
                    break;
                case LoginRequest login:
                    RequireText(errors, "Email", login.Email, MaxEmailLength);
                    RequireText(errors, "Password", login.Password, MaxPasswordLength);
                    OptionalText(errors, "TwoFactorCode", login.TwoFactorCode, MaxCodeLength);
                    OptionalText(errors, "TwoFactorRecoveryCode", login.TwoFactorRecoveryCode, MaxCodeLength);
                    break;
                case ForgotPasswordRequest forgot:
                    RequireText(errors, "Email", forgot.Email, MaxEmailLength);
                    break;
                case ResendConfirmationEmailRequest resend:
                    RequireText(errors, "Email", resend.Email, MaxEmailLength);
                    break;
                case ResetPasswordRequest reset:
                    RequireText(errors, "Email", reset.Email, MaxEmailLength);
                    RequireText(errors, "ResetCode", reset.ResetCode, MaxCodeLength);
                    RequireText(errors, "NewPassword", reset.NewPassword, MaxPasswordLength);
                    break;
                case InfoRequest info:
                    OptionalText(errors, "NewEmail", info.NewEmail, MaxEmailLength);
                    OptionalText(errors, "NewPassword", info.NewPassword, MaxPasswordLength);
                    OptionalText(errors, "OldPassword", info.OldPassword, MaxPasswordLength);
                    break;
                case RefreshRequest refresh:
                    RequireText(errors, "RefreshToken", refresh.RefreshToken, MaxCodeLength * 4);
                    break;
            }
        }

        if (errors.Count > 0)
        {
            return Results.ValidationProblem(
                errors,
                extensions: new Dictionary<string, object?> { ["errorCode"] = ErrorCode });
        }

        return await next(context);
    }

    private static bool IsConfirmEmailRequest(HttpRequest request)
    {
        return (HttpMethods.IsGet(request.Method) || HttpMethods.IsHead(request.Method))
            && request.Path.HasValue
            && request.Path.Value.EndsWith("/confirmEmail", StringComparison.OrdinalIgnoreCase);
    }

    private static void ValidateConfirmEmailQuery(
        Dictionary<string, string[]> errors,
        IQueryCollection query)
    {
        string? userId = query["userId"].Count == 1 ? query["userId"][0] : null;
        if (!Guid.TryParse(userId, out _))
        {
            errors["userId"] = ["Doğrulama bağlantısı geçersiz."];
        }

        string? code = query["code"].Count == 1 ? query["code"][0] : null;
        RequireText(errors, "code", code, MaxCodeLength);

        string? changedEmail = query["changedEmail"].Count == 1 ? query["changedEmail"][0] : null;
        OptionalText(errors, "changedEmail", changedEmail, MaxEmailLength);
    }

    private static void RequireText(
        Dictionary<string, string[]> errors,
        string field,
        string? value,
        int maxLength)
    {
        if (string.IsNullOrWhiteSpace(value))
        {
            errors[field] = ["Bu alan zorunludur."];
            return;
        }

        OptionalText(errors, field, value, maxLength);
    }

    private static void OptionalText(
        Dictionary<string, string[]> errors,
        string field,
        string? value,
        int maxLength)
    {
        if (value is not null && value.Length > maxLength)
        {
            errors[field] = [$"Bu alan en fazla {maxLength} karakter olabilir."];
        }
    }
}
