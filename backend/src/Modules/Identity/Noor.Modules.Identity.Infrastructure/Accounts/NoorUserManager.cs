using Microsoft.AspNetCore.Identity;
using Microsoft.Extensions.Logging;
using Microsoft.Extensions.Options;
using Noor.Modules.Identity.Infrastructure.Persistence;

namespace Noor.Modules.Identity.Infrastructure.Accounts;

/// <summary>
/// ASP.NET Core Identity does not rotate the security stamp when roles change. NOOR requires it
/// (AUTHENTICATION §4.3): admin tokens carry permissions and are validated against the stamp on every request,
/// so a role change must take effect immediately. Every role mutation therefore rotates the stamp here.
/// </summary>
public sealed class NoorUserManager(
    IUserStore<NoorUser> store,
    IOptions<IdentityOptions> optionsAccessor,
    IPasswordHasher<NoorUser> passwordHasher,
    IEnumerable<IUserValidator<NoorUser>> userValidators,
    IEnumerable<IPasswordValidator<NoorUser>> passwordValidators,
    ILookupNormalizer keyNormalizer,
    IdentityErrorDescriber errors,
    IServiceProvider services,
    ILogger<UserManager<NoorUser>> logger)
    : UserManager<NoorUser>(store, optionsAccessor, passwordHasher, userValidators, passwordValidators, keyNormalizer, errors, services, logger)
{
    public override async Task<IdentityResult> AddToRoleAsync(NoorUser user, string role) =>
        await RotateStampOnSuccessAsync(user, await base.AddToRoleAsync(user, role));

    public override async Task<IdentityResult> AddToRolesAsync(NoorUser user, IEnumerable<string> roles) =>
        await RotateStampOnSuccessAsync(user, await base.AddToRolesAsync(user, roles));

    public override async Task<IdentityResult> RemoveFromRoleAsync(NoorUser user, string role) =>
        await RotateStampOnSuccessAsync(user, await base.RemoveFromRoleAsync(user, role));

    public override async Task<IdentityResult> RemoveFromRolesAsync(NoorUser user, IEnumerable<string> roles) =>
        await RotateStampOnSuccessAsync(user, await base.RemoveFromRolesAsync(user, roles));

    private async Task<IdentityResult> RotateStampOnSuccessAsync(NoorUser user, IdentityResult result) =>
        result.Succeeded ? await UpdateSecurityStampAsync(user) : result;
}
