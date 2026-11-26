using System.Globalization;
using System.Security.Claims;
using System.Security.Cryptography;
using System.Text;
using Microsoft.Extensions.Options;
using Microsoft.IdentityModel.JsonWebTokens;
using Microsoft.IdentityModel.Tokens;
using Noor.Modules.Identity.Application.Abstractions;
using Noor.Modules.Identity.Domain.RefreshTokens;

namespace Noor.Modules.Identity.Infrastructure.Tokens;

/// <summary>Issues ES256 JWT access tokens and opaque refresh tokens (AUTHENTICATION §3).</summary>
internal sealed class JwtTokenIssuer(JwtSigningKey key, IOptions<IdentityModuleOptions> options, TimeProvider clock) : ITokenIssuer
{
    public const string SessionClaim = "sid";
    public const string SecurityStampClaim = "ver";
    public const string PermissionClaim = "perm";
    public const string MfaStageClaim = "mfa_stage";

    private static readonly JsonWebTokenHandler Handler = new() { SetDefaultTimesOnTokenCreation = false };

    private JwtOptions Jwt => options.Value.Jwt;

    public IssuedAccessToken CreateAccessToken(AccountSnapshot account, TokenClient client, Guid sessionId, IReadOnlyCollection<string> permissions)
    {
        ArgumentNullException.ThrowIfNull(account);
        ArgumentNullException.ThrowIfNull(permissions);

        var now = clock.GetUtcNow().UtcDateTime;
        var lifetime = TimeSpan.FromMinutes(client == TokenClient.Admin ? Jwt.AdminAccessTokenMinutes : Jwt.MobileAccessTokenMinutes);

        var claims = new List<Claim>
        {
            new(JwtRegisteredClaimNames.Sub, account.Id.ToString()),
            new(JwtRegisteredClaimNames.Jti, Guid.CreateVersion7().ToString("N")),
            new(SessionClaim, sessionId.ToString()),
            new(SecurityStampClaim, HashSecurityStamp(account.SecurityStamp)),
        };

        if (client == TokenClient.Admin)
        {
            claims.Add(new Claim("amr", "mfa"));
            claims.AddRange(permissions.Select(p => new Claim(PermissionClaim, p)));
        }

        var token = Handler.CreateToken(new SecurityTokenDescriptor
        {
            Issuer = Jwt.Issuer,
            Audience = client == TokenClient.Admin ? IdentityAudiences.Admin : IdentityAudiences.Mobile,
            Subject = new ClaimsIdentity(claims),
            IssuedAt = now,
            NotBefore = now,
            Expires = now + lifetime,
            SigningCredentials = key.SigningCredentials,
        });

        return new IssuedAccessToken(token, now + lifetime);
    }

    public IssuedRefreshToken CreateRefreshToken()
    {
        var token = Base64UrlEncoder.Encode(RandomNumberGenerator.GetBytes(32));
        return new IssuedRefreshToken(token, HashRefreshToken(token));
    }

    public string HashRefreshToken(string token) => Sha256Hex(token);

    public string HashSecurityStamp(string securityStamp) => Sha256Hex(securityStamp);

    public RefreshTokenLifetime LifetimeFor(TokenClient client) => client == TokenClient.Admin
        ? new RefreshTokenLifetime(TimeSpan.FromHours(Jwt.AdminRefreshSlidingHours), TimeSpan.FromDays(Jwt.AdminRefreshAbsoluteDays))
        : new RefreshTokenLifetime(TimeSpan.FromDays(Jwt.MobileRefreshSlidingDays), TimeSpan.FromDays(Jwt.MobileRefreshAbsoluteDays));

    public string CreateMfaToken(Guid userId, MfaStage stage)
    {
        var now = clock.GetUtcNow().UtcDateTime;
        return Handler.CreateToken(new SecurityTokenDescriptor
        {
            Issuer = Jwt.Issuer,
            Audience = IdentityAudiences.AdminMfa,
            Subject = new ClaimsIdentity(
            [
                new Claim(JwtRegisteredClaimNames.Sub, userId.ToString()),
                new Claim(MfaStageClaim, ((int)stage).ToString(CultureInfo.InvariantCulture)),
            ]),
            IssuedAt = now,
            NotBefore = now,
            Expires = now.AddMinutes(Jwt.MfaTokenMinutes),
            SigningCredentials = key.SigningCredentials,
        });
    }

    public async Task<Guid?> ValidateMfaTokenAsync(string token, MfaStage stage)
    {
        var result = await Handler.ValidateTokenAsync(token, new TokenValidationParameters
        {
            ValidIssuer = Jwt.Issuer,
            ValidAudience = IdentityAudiences.AdminMfa,
            IssuerSigningKey = key.SecurityKey,
            ValidAlgorithms = [SecurityAlgorithms.EcdsaSha256],
            ClockSkew = TimeSpan.FromSeconds(30),
            LifetimeValidator = (notBefore, expires, _, _) =>
            {
                var now = clock.GetUtcNow().UtcDateTime;
                return notBefore <= now.AddSeconds(30) && expires > now.AddSeconds(-30);
            },
        });

        if (!result.IsValid
            || !result.Claims.TryGetValue(MfaStageClaim, out var stageClaim)
            || Convert.ToString(stageClaim, CultureInfo.InvariantCulture) != ((int)stage).ToString(CultureInfo.InvariantCulture)
            || !result.Claims.TryGetValue(JwtRegisteredClaimNames.Sub, out var subject)
            || !Guid.TryParse(Convert.ToString(subject, CultureInfo.InvariantCulture), out var userId))
        {
            return null;
        }

        return userId;
    }

    public string AuthenticatorUri(string email, string sharedKey)
    {
        const string issuer = "NOOR Admin";
        return string.Create(
            CultureInfo.InvariantCulture,
            $"otpauth://totp/{Uri.EscapeDataString(issuer)}:{Uri.EscapeDataString(email)}?secret={sharedKey}&issuer={Uri.EscapeDataString(issuer)}&digits=6");
    }

    /// <summary>Validation parameters for the JWT bearer scheme of the given audience.</summary>
    public static TokenValidationParameters ValidationParameters(JwtSigningKey key, JwtOptions jwt, string audience) => new()
    {
        ValidIssuer = jwt.Issuer,
        ValidAudience = audience,
        IssuerSigningKey = key.SecurityKey,
        ValidAlgorithms = [SecurityAlgorithms.EcdsaSha256],
        ClockSkew = TimeSpan.FromSeconds(30),
        NameClaimType = JwtRegisteredClaimNames.Sub,
    };

    private static string Sha256Hex(string value) =>
        Convert.ToHexString(SHA256.HashData(Encoding.UTF8.GetBytes(value))).ToLowerInvariant();
}
