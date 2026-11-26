using Google.Apis.Auth;
using Microsoft.Extensions.Options;
using Noor.Modules.Identity.Application.Abstractions;

namespace Noor.Modules.Identity.Infrastructure.Accounts;

/// <summary>Validates Google ID tokens (signature, issuer, expiry, audience) with Google's published keys.</summary>
internal sealed class GoogleIdTokenValidator(IOptions<IdentityModuleOptions> options) : IExternalTokenValidator
{
    public const string ProviderName = "Google";

    public bool IsConfigured => options.Value.Google.ClientIds.Count > 0;

    public async Task<ExternalIdentity?> ValidateAsync(string idToken, CancellationToken cancellationToken)
    {
        try
        {
            var payload = await GoogleJsonWebSignature.ValidateAsync(idToken, new GoogleJsonWebSignature.ValidationSettings
            {
                Audience = options.Value.Google.ClientIds,
            });

            return string.IsNullOrEmpty(payload.Email)
                ? null
                : new ExternalIdentity(ProviderName, payload.Subject, payload.Email, payload.EmailVerified, payload.Name);
        }
        catch (InvalidJwtException)
        {
            return null;
        }
    }
}
