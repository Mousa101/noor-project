using Noor.Modules.Identity.Application.Abstractions;
using Noor.Modules.Identity.Domain;
using Noor.Modules.Identity.Domain.RefreshTokens;
using Noor.SharedKernel.Results;

namespace Noor.Modules.Identity.Application.Sessions;

public sealed record AccountDto(Guid Id, string Email, string DisplayName, bool EmailConfirmed);

/// <summary>Tokens returned after sign-in or refresh. The admin API moves the refresh token into a cookie.</summary>
public sealed record AuthSession(
    string AccessToken,
    DateTime AccessTokenExpiresAtUtc,
    string RefreshToken,
    DateTime RefreshTokenExpiresAtUtc,
    AccountDto Account,
    IReadOnlyList<string> Roles,
    IReadOnlyList<string> Permissions);

/// <summary>Issues, rotates and revokes sessions (AUTHENTICATION §3–4).</summary>
public sealed class SessionService(
    IUserAccounts accounts,
    IRefreshTokenStore refreshTokens,
    ITokenIssuer tokens,
    IClientInfo client,
    TimeProvider clock)
{
    public async Task<AuthSession> StartAsync(AccountSnapshot account, TokenClient tokenClient, CancellationToken cancellationToken)
    {
        ArgumentNullException.ThrowIfNull(account);

        var now = clock.GetUtcNow().UtcDateTime;
        var refresh = tokens.CreateRefreshToken();
        var token = RefreshToken.StartFamily(
            account.Id, tokenClient, refresh.Hash, tokens.HashSecurityStamp(account.SecurityStamp),
            tokens.LifetimeFor(tokenClient), now, client.IpAddress, client.UserAgent);

        refreshTokens.Add(token);
        await refreshTokens.SaveChangesAsync(cancellationToken);

        return await BuildSessionAsync(account, tokenClient, token, refresh.Token, cancellationToken);
    }

    public async Task<Result<AuthSession>> RefreshAsync(string presentedToken, TokenClient tokenClient, CancellationToken cancellationToken)
    {
        var now = clock.GetUtcNow().UtcDateTime;
        var current = await refreshTokens.FindByHashAsync(tokens.HashRefreshToken(presentedToken), cancellationToken);

        if (current is null || current.Client != tokenClient)
        {
            return IdentityErrors.InvalidRefreshToken;
        }

        if (current.IsRevoked)
        {
            // A rotated or revoked token was presented again: assume it was stolen and end the whole session.
            if (current.RevokedReason == RevocationReason.Rotated)
            {
                await RevokeFamilyAsync(current.FamilyId, RevocationReason.ReuseDetected, cancellationToken);
                return IdentityErrors.RefreshTokenReused;
            }

            return IdentityErrors.InvalidRefreshToken;
        }

        if (!current.IsUsable(now))
        {
            return IdentityErrors.InvalidRefreshToken;
        }

        var account = await accounts.FindByIdAsync(current.UserId, cancellationToken);
        if (account is null || !account.IsActive)
        {
            await RevokeFamilyAsync(current.FamilyId, RevocationReason.AccountDisabled, cancellationToken);
            return IdentityErrors.InvalidRefreshToken;
        }

        if (tokens.HashSecurityStamp(account.SecurityStamp) != current.SecurityStampHash)
        {
            await RevokeFamilyAsync(current.FamilyId, RevocationReason.SecurityStampChanged, cancellationToken);
            return IdentityErrors.InvalidRefreshToken;
        }

        var refresh = tokens.CreateRefreshToken();
        var successor = current.Rotate(refresh.Hash, tokens.LifetimeFor(tokenClient), now, client.IpAddress, client.UserAgent);
        refreshTokens.Add(successor);
        await refreshTokens.SaveChangesAsync(cancellationToken);

        return await BuildSessionAsync(account, tokenClient, successor, refresh.Token, cancellationToken);
    }

    /// <summary>Ends one session (the <c>sid</c> of the caller's access token).</summary>
    public Task EndSessionAsync(Guid sessionId, CancellationToken cancellationToken) =>
        RevokeFamilyAsync(sessionId, RevocationReason.Logout, cancellationToken);

    /// <summary>Ends every session of the user and invalidates outstanding access tokens.</summary>
    public async Task EndAllSessionsAsync(Guid userId, CancellationToken cancellationToken)
    {
        var now = clock.GetUtcNow().UtcDateTime;
        foreach (var token in await refreshTokens.GetUnrevokedForUserAsync(userId, cancellationToken))
        {
            token.Revoke(RevocationReason.LogoutAll, now);
        }

        await refreshTokens.SaveChangesAsync(cancellationToken);
        await accounts.RotateSecurityStampAsync(userId, cancellationToken);
    }

    private async Task RevokeFamilyAsync(Guid familyId, RevocationReason reason, CancellationToken cancellationToken)
    {
        var now = clock.GetUtcNow().UtcDateTime;
        foreach (var token in await refreshTokens.GetUnrevokedInFamilyAsync(familyId, cancellationToken))
        {
            token.Revoke(reason, now);
        }

        await refreshTokens.SaveChangesAsync(cancellationToken);
    }

    private async Task<AuthSession> BuildSessionAsync(
        AccountSnapshot account,
        TokenClient tokenClient,
        RefreshToken refreshToken,
        string rawRefreshToken,
        CancellationToken cancellationToken)
    {
        IReadOnlyList<string> roles = [];
        IReadOnlyList<string> permissions = [];
        if (tokenClient == TokenClient.Admin)
        {
            roles = await accounts.GetAdminRolesAsync(account.Id, cancellationToken);
            permissions = await accounts.GetPermissionsAsync(account.Id, cancellationToken);
        }

        var access = tokens.CreateAccessToken(account, tokenClient, refreshToken.FamilyId, permissions);
        return new AuthSession(
            access.Token,
            access.ExpiresAtUtc,
            rawRefreshToken,
            refreshToken.ExpiresAtUtc,
            new AccountDto(account.Id, account.Email, account.DisplayName, account.EmailConfirmed),
            roles,
            permissions);
    }
}
