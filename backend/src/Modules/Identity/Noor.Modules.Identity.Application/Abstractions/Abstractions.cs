using Noor.Modules.Identity.Domain.RefreshTokens;
using Noor.SharedKernel.Results;

namespace Noor.Modules.Identity.Application.Abstractions;

/// <summary>Read model of an account as the Application layer needs it.</summary>
public sealed record AccountSnapshot(
    Guid Id,
    string Email,
    string DisplayName,
    bool EmailConfirmed,
    bool IsActive,
    bool TwoFactorEnabled,
    string SecurityStamp);

/// <summary>An identity asserted by an external provider after token validation.</summary>
public sealed record ExternalIdentity(string Provider, string Subject, string Email, bool EmailVerified, string? Name);

/// <summary>
/// Account operations backed by ASP.NET Core Identity. Kept behind an interface so the Application layer has
/// no persistence or framework dependency (ADR-016).
/// </summary>
public interface IUserAccounts
{
    /// <summary>Creates the account and stages <c>UserRegistered</c> in the outbox, atomically.</summary>
    Task<Result<AccountSnapshot>> RegisterAsync(string email, string password, string displayName, CancellationToken cancellationToken);

    /// <summary>Checks the password with lockout accounting. Unknown emails and wrong passwords look identical.</summary>
    Task<Result<AccountSnapshot>> CheckPasswordAsync(string email, string password, CancellationToken cancellationToken);

    /// <summary>Finds or creates the account for an external identity, linking by verified email when safe.</summary>
    Task<Result<AccountSnapshot>> SignInExternalAsync(ExternalIdentity identity, CancellationToken cancellationToken);

    Task<AccountSnapshot?> FindByIdAsync(Guid userId, CancellationToken cancellationToken);

    Task<IReadOnlyList<string>> GetAdminRolesAsync(Guid userId, CancellationToken cancellationToken);

    Task<IReadOnlyList<string>> GetPermissionsAsync(Guid userId, CancellationToken cancellationToken);

    /// <summary>Returns the authenticator (TOTP) shared key, creating one if needed.</summary>
    Task<string> GetOrCreateAuthenticatorKeyAsync(Guid userId, CancellationToken cancellationToken);

    Task<bool> VerifyAuthenticatorCodeAsync(Guid userId, string code, CancellationToken cancellationToken);

    Task EnableTwoFactorAsync(Guid userId, CancellationToken cancellationToken);

    /// <summary>Invalidates every outstanding token of the user (logout-all, password change, suspension).</summary>
    Task RotateSecurityStampAsync(Guid userId, CancellationToken cancellationToken);
}

public interface IRefreshTokenStore
{
    void Add(RefreshToken token);

    Task<RefreshToken?> FindByHashAsync(string tokenHash, CancellationToken cancellationToken);

    Task<IReadOnlyList<RefreshToken>> GetUnrevokedInFamilyAsync(Guid familyId, CancellationToken cancellationToken);

    Task<IReadOnlyList<RefreshToken>> GetUnrevokedForUserAsync(Guid userId, CancellationToken cancellationToken);

    Task SaveChangesAsync(CancellationToken cancellationToken);
}

public sealed record IssuedAccessToken(string Token, DateTime ExpiresAtUtc);

public sealed record IssuedRefreshToken(string Token, string Hash);

/// <summary>Which half-finished admin sign-in an MFA token represents.</summary>
public enum MfaStage
{
    /// <summary>Password verified; the admin has no authenticator yet and must enrol.</summary>
    Setup = 1,

    /// <summary>Password verified; the admin must enter a code from the enrolled authenticator.</summary>
    Verify = 2,
}

public interface ITokenIssuer
{
    IssuedAccessToken CreateAccessToken(AccountSnapshot account, TokenClient client, Guid sessionId, IReadOnlyCollection<string> permissions);

    IssuedRefreshToken CreateRefreshToken();

    string HashRefreshToken(string token);

    string HashSecurityStamp(string securityStamp);

    RefreshTokenLifetime LifetimeFor(TokenClient client);

    /// <summary>Short-lived token proving the password step of an admin sign-in.</summary>
    string CreateMfaToken(Guid userId, MfaStage stage);

    Task<Guid?> ValidateMfaTokenAsync(string token, MfaStage stage);

    /// <summary>otpauth:// URI for authenticator apps.</summary>
    string AuthenticatorUri(string email, string sharedKey);
}

public interface IExternalTokenValidator
{
    bool IsConfigured { get; }

    Task<ExternalIdentity?> ValidateAsync(string idToken, CancellationToken cancellationToken);
}

/// <summary>Network details of the caller, recorded on sessions (never used for authorization).</summary>
public interface IClientInfo
{
    string? IpAddress { get; }

    string? UserAgent { get; }
}
