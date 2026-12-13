using System.Collections.Concurrent;
using Microsoft.AspNetCore.Identity;
using RezSaaS.Modules.Identity.Application;
using RezSaaS.Modules.Identity.Domain;

namespace RezSaaS.Modules.Identity.Infrastructure.Email;

/// <summary>
/// Local development/test sink. Builds the same message content as the SMTP sender (so link
/// generation is exercised) but never delivers or logs it. The last few messages are kept in
/// process memory only, for integration tests; nothing is written to logs or responses.
/// </summary>
public sealed class DevelopmentSinkEmailSender : IEmailSender<UserAccount>, IUserTransactionalEmailSender
{
    private const int MaxRetainedMessages = 50;

    private readonly ConcurrentQueue<DevelopmentSinkEmailMessage> messages = new();
    private readonly string publicWebOrigin;

    public DevelopmentSinkEmailSender(string publicWebOrigin)
    {
        this.publicWebOrigin = publicWebOrigin;
    }

    public IReadOnlyList<DevelopmentSinkEmailMessage> RetainedMessages => messages.ToArray();

    public Task SendConfirmationLinkAsync(
        UserAccount user,
        string email,
        string confirmationLink)
    {
        Retain(email, IdentityEmailContent.CreateEmailConfirmation(publicWebOrigin, confirmationLink));

        return Task.CompletedTask;
    }

    public Task SendPasswordResetCodeAsync(UserAccount user, string email, string resetCode)
    {
        Retain(email, IdentityEmailContent.CreatePasswordResetCode(publicWebOrigin, email, resetCode));

        return Task.CompletedTask;
    }

    public Task SendPasswordResetLinkAsync(UserAccount user, string email, string resetLink)
    {
        Retain(email, IdentityEmailContent.CreatePasswordResetLink(resetLink));

        return Task.CompletedTask;
    }

    public Task SendAsync(
        UserAccount user,
        string email,
        string subject,
        string body,
        CancellationToken cancellationToken = default)
    {
        Retain(email, new IdentityEmailMessage(subject, body));

        return Task.CompletedTask;
    }

    private void Retain(string email, IdentityEmailMessage message)
    {
        messages.Enqueue(new DevelopmentSinkEmailMessage(email, message.Subject, message.Body));

        while (messages.Count > MaxRetainedMessages)
        {
            if (!messages.TryDequeue(out _))
            {
                break;
            }
        }
    }
}

public sealed record DevelopmentSinkEmailMessage(string To, string Subject, string Body);
