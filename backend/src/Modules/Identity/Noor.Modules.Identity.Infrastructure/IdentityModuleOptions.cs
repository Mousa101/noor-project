namespace Noor.Modules.Identity.Infrastructure;

/// <summary>Configuration section <c>Identity</c>.</summary>
public sealed class IdentityModuleOptions
{
    public const string Section = "Identity";

    public JwtOptions Jwt { get; set; } = new();

    public GoogleOptions Google { get; set; } = new();

    public BootstrapOptions Bootstrap { get; set; } = new();
}

public sealed class JwtOptions
{
    public string Issuer { get; set; } = "noor";

    /// <summary>
    /// PKCS#8 PEM of an ECDSA P-256 private key (ES256). Required outside Development/Testing; it must come
    /// from a secret store, never from appsettings. Development generates an ephemeral key per process.
    /// </summary>
    public string? SigningKeyPem { get; set; }

    public int MobileAccessTokenMinutes { get; set; } = 15;

    public int AdminAccessTokenMinutes { get; set; } = 10;

    public int MobileRefreshSlidingDays { get; set; } = 60;

    public int MobileRefreshAbsoluteDays { get; set; } = 180;

    public int AdminRefreshSlidingHours { get; set; } = 12;

    public int AdminRefreshAbsoluteDays { get; set; } = 7;

    public int MfaTokenMinutes { get; set; } = 5;
}

public sealed class GoogleOptions
{
    /// <summary>OAuth client ids whose ID tokens are accepted (Android app, web). Empty disables Google sign-in.</summary>
    public IList<string> ClientIds { get; } = [];
}

public sealed class BootstrapOptions
{
    /// <summary>
    /// When set and no Super Admin exists yet, the already-registered account with this email is granted the
    /// Super Admin role at API startup. No password is ever placed in configuration.
    /// </summary>
    public string? SuperAdminEmail { get; set; }
}

/// <summary>Token audiences. Each API surface accepts only its own (AUTHENTICATION §3).</summary>
public static class IdentityAudiences
{
    public const string Mobile = "noor-mobile";
    public const string Admin = "noor-admin";
    public const string AdminMfa = "noor-admin-mfa";
}
