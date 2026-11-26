using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;
using Noor.BuildingBlocks.Infrastructure.Outbox;
using Noor.Modules.Identity.Application.Abstractions;
using Noor.Modules.Identity.Contracts;
using Noor.Modules.Identity.Domain;
using Noor.Modules.Identity.Domain.Roles;
using Noor.Modules.Identity.Infrastructure.Persistence;
using Noor.SharedKernel.Results;

namespace Noor.Modules.Identity.Infrastructure.Accounts;

/// <summary><see cref="IUserAccounts"/> on top of ASP.NET Core Identity's <see cref="UserManager{TUser}"/>.</summary>
internal sealed class UserAccounts(
    UserManager<NoorUser> users,
    IPasswordHasher<NoorUser> passwordHasher,
    IdentityDb db,
    TimeProvider clock) : IUserAccounts
{
    private static readonly HashSet<string> AdminRoleNames = [.. AdminRoles.All.Select(r => r.Name)];

    // Verified against when the email is unknown, so both paths cost one password hash (no timing oracle).
    private static readonly Lazy<string> DummyHash = new(() =>
        new PasswordHasher<NoorUser>().HashPassword(new NoorUser(), Guid.NewGuid().ToString()));

    public async Task<Result<AccountSnapshot>> RegisterAsync(string email, string password, string displayName, CancellationToken cancellationToken)
    {
        if (await users.FindByEmailAsync(email) is not null)
        {
            return IdentityErrors.EmailAlreadyRegistered;
        }

        var user = NewUser(email, displayName, emailConfirmed: false);

        // The outbox row is tracked before CreateAsync, whose single SaveChanges persists both atomically.
        var outbox = db.OutboxMessages.Add(OutboxMessage.From(new UserRegistered(user.Id, email, displayName, "password")));
        try
        {
            var created = await users.CreateAsync(user, password);
            if (!created.Succeeded)
            {
                outbox.State = EntityState.Detached;
                return MapCreateErrors(created);
            }
        }
        catch (DbUpdateException)
        {
            // Lost a race with a concurrent registration of the same email (unique index).
            outbox.State = EntityState.Detached;
            db.Entry(user).State = EntityState.Detached;
            return IdentityErrors.EmailAlreadyRegistered;
        }

        return Snapshot(user);
    }

    public async Task<Result<AccountSnapshot>> CheckPasswordAsync(string email, string password, CancellationToken cancellationToken)
    {
        var user = await users.FindByEmailAsync(email);
        if (user is null)
        {
            passwordHasher.VerifyHashedPassword(new NoorUser(), DummyHash.Value, password);
            return IdentityErrors.InvalidCredentials;
        }

        if (await users.IsLockedOutAsync(user))
        {
            return IdentityErrors.LockedOut;
        }

        if (!await users.CheckPasswordAsync(user, password))
        {
            await users.AccessFailedAsync(user);
            return await users.IsLockedOutAsync(user) ? IdentityErrors.LockedOut : IdentityErrors.InvalidCredentials;
        }

        await users.ResetAccessFailedCountAsync(user);
        return Snapshot(user);
    }

    public async Task<Result<AccountSnapshot>> SignInExternalAsync(ExternalIdentity identity, CancellationToken cancellationToken)
    {
        ArgumentNullException.ThrowIfNull(identity);

        var linked = await users.FindByLoginAsync(identity.Provider, identity.Subject);
        if (linked is not null)
        {
            return Snapshot(linked);
        }

        if (!identity.EmailVerified)
        {
            return IdentityErrors.ExternalEmailNotVerified;
        }

        var existing = await users.FindByEmailAsync(identity.Email);
        if (existing is not null)
        {
            if (!existing.EmailConfirmed)
            {
                // Pre-hijacking defence: someone may have registered this unconfirmed email before its real owner.
                // The provider proved ownership, so drop the unverified password and end any existing sessions.
                if (await users.HasPasswordAsync(existing))
                {
                    await users.RemovePasswordAsync(existing);
                }

                existing.EmailConfirmed = true;
                await users.UpdateAsync(existing);
                await users.UpdateSecurityStampAsync(existing);
            }

            await users.AddLoginAsync(existing, new UserLoginInfo(identity.Provider, identity.Subject, identity.Provider));
            return Snapshot(existing);
        }

        var displayName = string.IsNullOrWhiteSpace(identity.Name) ? identity.Email.Split('@')[0] : identity.Name.Trim();
        displayName = displayName.Length > 50 ? displayName[..50] : displayName;
        var user = NewUser(identity.Email, displayName, emailConfirmed: true);

        var outbox = db.OutboxMessages.Add(OutboxMessage.From(
            new UserRegistered(user.Id, identity.Email, displayName, identity.Provider.ToLowerInvariant())));
        var created = await users.CreateAsync(user);
        if (!created.Succeeded)
        {
            outbox.State = EntityState.Detached;
            return MapCreateErrors(created);
        }

        await users.AddLoginAsync(user, new UserLoginInfo(identity.Provider, identity.Subject, identity.Provider));
        return Snapshot(user);
    }

    public async Task<AccountSnapshot?> FindByIdAsync(Guid userId, CancellationToken cancellationToken) =>
        await users.FindByIdAsync(userId.ToString()) is { } user ? Snapshot(user) : null;

    public async Task<IReadOnlyList<string>> GetAdminRolesAsync(Guid userId, CancellationToken cancellationToken)
    {
        var names = await (from userRole in db.UserRoles
                           join role in db.Roles on userRole.RoleId equals role.Id
                           where userRole.UserId == userId
                           orderby role.Name
                           select role.Name!)
            .ToListAsync(cancellationToken);

        return [.. names.Where(AdminRoleNames.Contains)];
    }

    public async Task<IReadOnlyList<string>> GetPermissionsAsync(Guid userId, CancellationToken cancellationToken) =>
        await (from userRole in db.UserRoles
               join rolePermission in db.RolePermissions on userRole.RoleId equals rolePermission.RoleId
               where userRole.UserId == userId
               select rolePermission.PermissionCode)
            .Distinct()
            .OrderBy(code => code)
            .ToListAsync(cancellationToken);

    public async Task<string> GetOrCreateAuthenticatorKeyAsync(Guid userId, CancellationToken cancellationToken)
    {
        var user = await RequireUserAsync(userId);
        var key = await users.GetAuthenticatorKeyAsync(user);
        if (string.IsNullOrEmpty(key))
        {
            await users.ResetAuthenticatorKeyAsync(user);
            key = await users.GetAuthenticatorKeyAsync(user);
        }

        return key!;
    }

    public async Task<bool> VerifyAuthenticatorCodeAsync(Guid userId, string code, CancellationToken cancellationToken)
    {
        var user = await RequireUserAsync(userId);
        return await users.VerifyTwoFactorTokenAsync(user, TokenOptions.DefaultAuthenticatorProvider, code);
    }

    public async Task EnableTwoFactorAsync(Guid userId, CancellationToken cancellationToken) =>
        await users.SetTwoFactorEnabledAsync(await RequireUserAsync(userId), true);

    public async Task RotateSecurityStampAsync(Guid userId, CancellationToken cancellationToken) =>
        await users.UpdateSecurityStampAsync(await RequireUserAsync(userId));

    private async Task<NoorUser> RequireUserAsync(Guid userId) =>
        await users.FindByIdAsync(userId.ToString()) ?? throw new InvalidOperationException($"User {userId} not found.");

    private NoorUser NewUser(string email, string displayName, bool emailConfirmed) => new()
    {
        Id = Guid.CreateVersion7(),
        UserName = email,
        Email = email,
        EmailConfirmed = emailConfirmed,
        DisplayName = displayName,
        CreatedAtUtc = clock.GetUtcNow().UtcDateTime,
    };

    private static AccountSnapshot Snapshot(NoorUser user) => new(
        user.Id,
        user.Email ?? string.Empty,
        user.DisplayName,
        user.EmailConfirmed,
        user.Status != UserStatus.Deleted,
        user.TwoFactorEnabled,
        user.SecurityStamp ?? string.Empty);

    private static Error MapCreateErrors(IdentityResult result)
    {
        if (result.Errors.Any(e => e.Code is nameof(IdentityErrorDescriber.DuplicateEmail) or nameof(IdentityErrorDescriber.DuplicateUserName)))
        {
            return IdentityErrors.EmailAlreadyRegistered;
        }

        var field = result.Errors.All(e => e.Code.StartsWith("Password", StringComparison.Ordinal)) ? "Password" : "Email";
        return IdentityErrors.PasswordRejected(new Dictionary<string, string[]>(StringComparer.Ordinal)
        {
            [field] = [.. result.Errors.Select(e => e.Description)],
        });
    }
}
