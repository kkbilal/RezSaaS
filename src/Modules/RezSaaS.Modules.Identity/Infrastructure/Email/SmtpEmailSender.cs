using System.Net;
using System.Net.Mail;
using Microsoft.AspNetCore.Identity;
using RezSaaS.Modules.Identity.Application;
using RezSaaS.Modules.Identity.Configuration;
using RezSaaS.Modules.Identity.Domain;

namespace RezSaaS.Modules.Identity.Infrastructure.Email;

public sealed class SmtpEmailSender : IEmailSender<UserAccount>, IUserTransactionalEmailSender
{
    private readonly IdentitySmtpEmailOptions options;
    private readonly string publicWebOrigin;

    public SmtpEmailSender(IdentitySmtpEmailOptions options, string publicWebOrigin)
    {
        this.options = options;
        this.publicWebOrigin = publicWebOrigin;
    }

    public Task SendConfirmationLinkAsync(
        UserAccount user,
        string email,
        string confirmationLink)
    {
        // MapIdentityApi'nin API-host'lu ve HTML-encode edilmis linki yok sayilir; web
        // uygulamasinin /e-posta-dogrula sayfasina giden duz metin link uretilir.
        IdentityEmailMessage message =
            IdentityEmailContent.CreateEmailConfirmation(publicWebOrigin, confirmationLink);

        return SendAsync(user, email, message.Subject, message.Body);
    }

    public Task SendPasswordResetCodeAsync(UserAccount user, string email, string resetCode)
    {
        IdentityEmailMessage message =
            IdentityEmailContent.CreatePasswordResetCode(publicWebOrigin, email, resetCode);

        return SendAsync(user, email, message.Subject, message.Body);
    }

    public Task SendPasswordResetLinkAsync(UserAccount user, string email, string resetLink)
    {
        IdentityEmailMessage message = IdentityEmailContent.CreatePasswordResetLink(resetLink);

        return SendAsync(user, email, message.Subject, message.Body);
    }

    public async Task SendAsync(
        UserAccount user,
        string email,
        string subject,
        string body,
        CancellationToken cancellationToken = default)
    {
        using MailMessage message = new()
        {
            From = new MailAddress(options.FromAddress, options.FromName),
            Subject = subject,
            SubjectEncoding = System.Text.Encoding.UTF8,
            Body = body,
            BodyEncoding = System.Text.Encoding.UTF8,
            IsBodyHtml = false,
        };
        message.To.Add(email);

        using SmtpClient client = new(options.Host, options.Port)
        {
            EnableSsl = options.UseSsl,
        };

        if (!string.IsNullOrWhiteSpace(options.UserName))
        {
            client.Credentials = new NetworkCredential(options.UserName, options.Password);
        }

        await client.SendMailAsync(message, cancellationToken);
    }
}
