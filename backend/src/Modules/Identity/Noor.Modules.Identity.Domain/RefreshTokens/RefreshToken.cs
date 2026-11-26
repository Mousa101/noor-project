using Noor.SharedKernel.Domain;

namespace Noor.Modules.Identity.Domain.RefreshTokens;

/// <summary>Which client a session belongs to. Mobile and admin sessions never mix (AUTHENTICATION §3).</summary>
public enum TokenClient
{
    Mobile = 1,
    Admin = 2,
}

/// <summary>Lifetimes of a session family.</summary>
/// <param name="Sliding">Each rotation extends the session by this much…</param>
/// <param name="Absolute">…but never beyond this, counted from the first sign-in of the family.</param>
public sealed record RefreshTokenLifetime(TimeSpan Sliding, TimeSpan Absolute);

/// <summary>
/// One opaque refresh token. Only its SHA-256 hash is stored. Tokens of one sign-in form a <see cref="FamilyId"/>
/// (the session, exposed as the <c>sid</c> claim). Every refresh rotates the token; presenting a token that was
/// already rotated or revoked indicates theft and revokes the whole family.
/// </summary>
public sealed class RefreshToken : AggregateRoot<Guid>
{
    private RefreshToken()
    {
        TokenHash = string.Empty;
        SecurityStampHash = string.Empty;
    }

    public Guid UserId { get; private set; }

    public string TokenHash { get; private set; }

    public Guid FamilyId { get; private set; }

    public TokenClient Client { get; private set; }

    /// <summary>Hash of the user's security stamp at issuance; a changed stamp invalidates the session.</summary>
    public string SecurityStampHash { get; private set; }

    public DateTime CreatedAtUtc { get; private set; }

    public DateTime ExpiresAtUtc { get; private set; }

    public DateTime AbsoluteExpiresAtUtc { get; private set; }

    public DateTime? RevokedAtUtc { get; private set; }

    public RevocationReason? RevokedReason { get; private set; }

    public Guid? ReplacedById { get; private set; }

    public string? CreatedByIp { get; private set; }

    public string? UserAgent { get; private set; }

    public bool IsRevoked => RevokedAtUtc is not null;

    /// <summary>Starts a new session family (a fresh sign-in).</summary>
    public static RefreshToken StartFamily(
        Guid userId,
        TokenClient client,
        string tokenHash,
        string securityStampHash,
        RefreshTokenLifetime lifetime,
        DateTime nowUtc,
        string? ip,
        string? userAgent)
    {
        ArgumentNullException.ThrowIfNull(lifetime);

        var absolute = nowUtc + lifetime.Absolute;
        return Create(userId, client, Guid.CreateVersion7(), tokenHash, securityStampHash, nowUtc, Min(nowUtc + lifetime.Sliding, absolute), absolute, ip, userAgent);
    }

    public bool IsUsable(DateTime nowUtc) => !IsRevoked && nowUtc < ExpiresAtUtc;

    /// <summary>
    /// Replaces this token with a new one in the same family. The family's absolute expiry is preserved.
    /// The caller must have checked <see cref="IsUsable"/>.
    /// </summary>
    public RefreshToken Rotate(string newTokenHash, RefreshTokenLifetime lifetime, DateTime nowUtc, string? ip, string? userAgent)
    {
        ArgumentNullException.ThrowIfNull(lifetime);
        if (!IsUsable(nowUtc))
        {
            throw new InvalidOperationException("Only a usable refresh token can be rotated.");
        }

        var successor = Create(
            UserId, Client, FamilyId, newTokenHash, SecurityStampHash, nowUtc,
            Min(nowUtc + lifetime.Sliding, AbsoluteExpiresAtUtc), AbsoluteExpiresAtUtc, ip, userAgent);

        RevokedAtUtc = nowUtc;
        RevokedReason = RevocationReason.Rotated;
        ReplacedById = successor.Id;
        return successor;
    }

    public void Revoke(RevocationReason reason, DateTime nowUtc)
    {
        if (IsRevoked)
        {
            return;
        }

        RevokedAtUtc = nowUtc;
        RevokedReason = reason;
    }

    private static RefreshToken Create(
        Guid userId,
        TokenClient client,
        Guid familyId,
        string tokenHash,
        string securityStampHash,
        DateTime nowUtc,
        DateTime expiresAtUtc,
        DateTime absoluteExpiresAtUtc,
        string? ip,
        string? userAgent) =>
        new()
        {
            Id = Guid.CreateVersion7(),
            UserId = userId,
            Client = client,
            FamilyId = familyId,
            TokenHash = tokenHash,
            SecurityStampHash = securityStampHash,
            CreatedAtUtc = nowUtc,
            ExpiresAtUtc = expiresAtUtc,
            AbsoluteExpiresAtUtc = absoluteExpiresAtUtc,
            CreatedByIp = Truncate(ip, 64),
            UserAgent = Truncate(userAgent, 256),
        };

    private static DateTime Min(DateTime a, DateTime b) => a < b ? a : b;

    private static string? Truncate(string? value, int max) =>
        value is null || value.Length <= max ? value : value[..max];
}

public enum RevocationReason
{
    Rotated = 1,
    Logout = 2,
    LogoutAll = 3,
    ReuseDetected = 4,
    SecurityStampChanged = 5,
    AccountDisabled = 6,
}
