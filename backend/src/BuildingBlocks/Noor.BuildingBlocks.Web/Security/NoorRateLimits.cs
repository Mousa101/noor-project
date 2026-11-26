namespace Noor.BuildingBlocks.Web.Security;

/// <summary>Named rate-limit policies registered by the API host (AUTHENTICATION §8).</summary>
public static class NoorRateLimits
{
    /// <summary>Credential endpoints: login, register, refresh, MFA. 10 requests per minute per client IP.</summary>
    public const string Auth = "auth";
}
