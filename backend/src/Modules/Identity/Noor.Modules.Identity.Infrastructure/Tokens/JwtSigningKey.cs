using System.Security.Cryptography;
using Microsoft.Extensions.Hosting;
using Microsoft.Extensions.Options;
using Microsoft.IdentityModel.Tokens;

namespace Noor.Modules.Identity.Infrastructure.Tokens;

/// <summary>
/// The ES256 key that signs NOOR access and MFA tokens (AUTHENTICATION §3). Loaded from configuration
/// (secret store) in deployed environments; generated per process in Development and Testing only.
/// </summary>
public sealed class JwtSigningKey : IDisposable
{
    private readonly ECDsa _ecdsa;

    public JwtSigningKey(IOptions<IdentityModuleOptions> options, IHostEnvironment environment)
    {
        ArgumentNullException.ThrowIfNull(options);
        ArgumentNullException.ThrowIfNull(environment);

        _ecdsa = ECDsa.Create(ECCurve.NamedCurves.nistP256);
        var pem = options.Value.Jwt.SigningKeyPem;
        if (!string.IsNullOrWhiteSpace(pem))
        {
            _ecdsa.ImportFromPem(pem);
        }
        else if (!environment.IsDevelopment() && !environment.IsEnvironment("Testing"))
        {
            throw new InvalidOperationException(
                "Identity:Jwt:SigningKeyPem must be configured outside Development/Testing (ECDSA P-256 private key, PEM).");
        }

        var parameters = _ecdsa.ExportParameters(includePrivateParameters: false);
        var thumbprint = SHA256.HashData([.. parameters.Q.X!, .. parameters.Q.Y!]);
        SecurityKey = new ECDsaSecurityKey(_ecdsa) { KeyId = Convert.ToHexString(thumbprint, 0, 8).ToLowerInvariant() };
        SigningCredentials = new SigningCredentials(SecurityKey, SecurityAlgorithms.EcdsaSha256);
    }

    public ECDsaSecurityKey SecurityKey { get; }

    public SigningCredentials SigningCredentials { get; }

    public void Dispose() => _ecdsa.Dispose();
}
