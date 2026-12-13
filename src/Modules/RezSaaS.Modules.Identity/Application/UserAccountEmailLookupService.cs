using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;
using RezSaaS.BuildingBlocks.Identity;
using RezSaaS.BuildingBlocks.Security;
using RezSaaS.Modules.Identity.Domain;
using RezSaaS.Modules.Identity.Infrastructure.Persistence;

namespace RezSaaS.Modules.Identity.Application;

public sealed class UserAccountEmailLookupService : IUserAccountEmailLookup
{
    public const int MaxEmailLength = 256;

    private readonly IdentityDbContext dbContext;
    private readonly ILookupNormalizer lookupNormalizer;

    public UserAccountEmailLookupService(
        IdentityDbContext dbContext,
        ILookupNormalizer lookupNormalizer)
    {
        this.dbContext = dbContext;
        this.lookupNormalizer = lookupNormalizer;
    }

    public async Task<UserAccountEmailLookupResult?> FindActiveByEmailAsync(
        string email,
        CancellationToken cancellationToken = default)
    {
        if (string.IsNullOrWhiteSpace(email))
        {
            return null;
        }

        string trimmedEmail = email.Trim();

        if (trimmedEmail.Length > MaxEmailLength)
        {
            return null;
        }

        string? normalizedEmail = lookupNormalizer.NormalizeEmail(trimmedEmail);

        if (string.IsNullOrEmpty(normalizedEmail))
        {
            return null;
        }

        AccountSeed? account = await dbContext.Users
            .AsNoTracking()
            .Where(entity => entity.NormalizedEmail == normalizedEmail
                && entity.Status == AccountStatus.Active)
            .Select(entity => new AccountSeed(entity.Id, entity.Email))
            .SingleOrDefaultAsync(cancellationToken);

        return account is null
            ? null
            : new UserAccountEmailLookupResult(
                account.Id,
                PiiMasker.MaskEmail(account.Email ?? string.Empty));
    }

    private sealed record AccountSeed(Guid Id, string? Email);
}
