using Microsoft.AspNetCore.Identity;
using Microsoft.Extensions.Logging;
using Microsoft.Extensions.Options;
using Noor.BuildingBlocks.Infrastructure.Startup;
using Noor.Modules.Identity.Domain.Roles;
using Noor.Modules.Identity.Infrastructure.Persistence;

namespace Noor.Modules.Identity.Infrastructure.Accounts;

/// <summary>
/// Grants Super Admin to <c>Identity:Bootstrap:SuperAdminEmail</c> when no Super Admin exists yet. The account
/// must already be registered; admins then enrol MFA on first admin sign-in. Idempotent and harmless once
/// a Super Admin exists, so it can stay configured.
/// </summary>
internal sealed partial class SuperAdminBootstrapper(
    UserManager<NoorUser> users,
    IOptions<IdentityModuleOptions> options,
    ILogger<SuperAdminBootstrapper> logger) : IStartupTask
{
    public int Order => 100;

    public async Task ExecuteAsync(CancellationToken cancellationToken)
    {
        var email = options.Value.Bootstrap.SuperAdminEmail;
        if (string.IsNullOrWhiteSpace(email))
        {
            return;
        }

        if ((await users.GetUsersInRoleAsync(AdminRoles.SuperAdmin)).Count > 0)
        {
            return;
        }

        var user = await users.FindByEmailAsync(email);
        if (user is null)
        {
            LogAccountMissing(logger);
            return;
        }

        var result = await users.AddToRoleAsync(user, AdminRoles.SuperAdmin);
        if (result.Succeeded)
        {
            LogGranted(logger, user.Id);
        }
    }

    [LoggerMessage(Level = LogLevel.Warning, Message = "Super Admin bootstrap skipped: the configured account is not registered yet")]
    private static partial void LogAccountMissing(ILogger logger);

    [LoggerMessage(Level = LogLevel.Warning, Message = "Super Admin role granted to user {UserId} by bootstrap configuration")]
    private static partial void LogGranted(ILogger logger, Guid userId);
}
