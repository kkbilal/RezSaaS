using System.Net;
using Microsoft.AspNetCore.WebUtilities;
using Microsoft.Extensions.Primitives;

namespace RezSaaS.Modules.Identity.Infrastructure.Email;

/// <summary>
/// Builds Turkish plain-text identity e-mails whose links point at the public web app
/// (Identity:PublicWebOrigin) instead of the API host MapIdentityApi generates.
/// Links and tokens are never logged; exceptions never include the link or token.
/// </summary>
public static class IdentityEmailContent
{
    public const string DefaultDevelopmentWebOrigin = "http://localhost:3000";
    public const string EmailConfirmationPath = "/e-posta-dogrula";
    public const string PasswordResetPath = "/sifre-sifirla";

    public static IdentityEmailMessage CreateEmailConfirmation(
        string publicWebOrigin,
        string encodedConfirmationLink)
    {
        Dictionary<string, StringValues> query =
            ParseQuery(encodedConfirmationLink);
        string userId = GetRequiredQueryValue(query, "userId");
        string code = GetRequiredQueryValue(query, "code");
        string? changedEmail = GetOptionalQueryValue(query, "changedEmail");
        string link = BuildUrl(
            publicWebOrigin,
            EmailConfirmationPath,
            ("userId", userId),
            ("code", code),
            ("changedEmail", changedEmail));
        bool isEmailChange = changedEmail is not null;
        string subject = isEmailChange
            ? "RezSaaS: Yeni e-posta adresini doğrula"
            : "RezSaaS: E-posta adresini doğrula";
        string intro = isEmailChange
            ? "Hesabındaki e-posta adresini değiştirmek için yeni adresini doğrulaman gerekiyor."
            : "RezSaaS hesabını kullanmaya başlamak için e-posta adresini doğrulaman gerekiyor.";
        string body =
            "Merhaba,\n\n"
            + intro + " Aşağıdaki bağlantıya tıkla:\n\n"
            + link + "\n\n"
            + "Bu isteği sen yapmadıysan bu e-postayı yok sayabilirsin.\n\n"
            + "RezSaaS";

        return new IdentityEmailMessage(subject, body);
    }

    public static IdentityEmailMessage CreatePasswordResetCode(
        string publicWebOrigin,
        string email,
        string resetCode)
    {
        if (string.IsNullOrWhiteSpace(email) || string.IsNullOrWhiteSpace(resetCode))
        {
            throw new InvalidOperationException("Password reset e-mail requires an address and a code.");
        }

        string link = BuildUrl(
            publicWebOrigin,
            PasswordResetPath,
            ("email", email.Trim()),
            ("code", resetCode));

        return CreatePasswordResetMessage(link);
    }

    public static IdentityEmailMessage CreatePasswordResetLink(string encodedResetLink)
    {
        if (string.IsNullOrWhiteSpace(encodedResetLink))
        {
            throw new InvalidOperationException("Password reset e-mail requires a link.");
        }

        return CreatePasswordResetMessage(WebUtility.HtmlDecode(encodedResetLink));
    }

    public static string NormalizeOrigin(string? publicWebOrigin)
    {
        string origin = string.IsNullOrWhiteSpace(publicWebOrigin)
            ? DefaultDevelopmentWebOrigin
            : publicWebOrigin.Trim();

        return origin.TrimEnd('/');
    }

    private static IdentityEmailMessage CreatePasswordResetMessage(string link)
    {
        string body =
            "Merhaba,\n\n"
            + "Şifreni sıfırlamak için bir istek aldık. Yeni şifreni belirlemek için aşağıdaki bağlantıya tıkla:\n\n"
            + link + "\n\n"
            + "Bu isteği sen yapmadıysan bu e-postayı yok sayabilirsin; şifren değişmez.\n\n"
            + "RezSaaS";

        return new IdentityEmailMessage("RezSaaS: Şifreni sıfırla", body);
    }

    private static Dictionary<string, StringValues> ParseQuery(string encodedLink)
    {
        if (string.IsNullOrWhiteSpace(encodedLink))
        {
            throw new InvalidOperationException("Confirmation link is missing.");
        }

        // MapIdentityApi HTML-encodes the link (&amp;) for HTML bodies; we send plain text.
        string decodedLink = WebUtility.HtmlDecode(encodedLink.Trim());
        int queryIndex = decodedLink.IndexOf('?', StringComparison.Ordinal);

        if (queryIndex < 0)
        {
            throw new InvalidOperationException("Confirmation link has no query string.");
        }

        return QueryHelpers.ParseQuery(decodedLink[queryIndex..]);
    }

    private static string GetRequiredQueryValue(
        Dictionary<string, StringValues> query,
        string name)
    {
        return GetOptionalQueryValue(query, name)
            ?? throw new InvalidOperationException(
                $"Confirmation link is missing the '{name}' parameter.");
    }

    private static string? GetOptionalQueryValue(
        Dictionary<string, StringValues> query,
        string name)
    {
        foreach (KeyValuePair<string, StringValues> pair in query)
        {
            if (string.Equals(pair.Key, name, StringComparison.OrdinalIgnoreCase))
            {
                string? value = pair.Value.FirstOrDefault();

                return string.IsNullOrEmpty(value) ? null : value;
            }
        }

        return null;
    }

    private static string BuildUrl(
        string publicWebOrigin,
        string path,
        params (string Name, string? Value)[] parameters)
    {
        string query = string.Join(
            "&",
            parameters
                .Where(parameter => parameter.Value is not null)
                .Select(parameter =>
                    parameter.Name + "=" + Uri.EscapeDataString(parameter.Value!)));

        return NormalizeOrigin(publicWebOrigin) + path + "?" + query;
    }
}

public sealed record IdentityEmailMessage(string Subject, string Body);
