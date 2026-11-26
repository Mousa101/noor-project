using Microsoft.AspNetCore.Builder;
using Noor.BuildingBlocks.Web.Http;

namespace Noor.BuildingBlocks.Web.Security;

/// <summary>
/// Authentication schemes and authorization helpers shared by all modules (AUTHENTICATION §3, §6).
/// Mobile and admin tokens have different audiences and are never interchangeable.
/// </summary>
public static class NoorAuthorization
{
    /// <summary>JWT bearer scheme for <c>/api/v1</c> (audience <c>noor-mobile</c>).</summary>
    public const string MobileScheme = "Mobile";

    /// <summary>JWT bearer scheme for <c>/api/admin/v1</c> (audience <c>noor-admin</c>).</summary>
    public const string AdminScheme = "Admin";

    /// <summary>Policy: an authenticated registered user calling the mobile API.</summary>
    public const string RegisteredPolicy = "registered";

    /// <summary>Policy: any authenticated admin (MFA completed) calling the admin API.</summary>
    public const string AdminPolicy = "admin";

    public const string PermissionClaimType = HttpCurrentUser.PermissionClaimType;

    /// <summary>Requires a registered user (mobile token). Guests get 401.</summary>
    public static TBuilder RequireRegisteredUser<TBuilder>(this TBuilder builder)
        where TBuilder : IEndpointConventionBuilder =>
        builder.RequireAuthorization(RegisteredPolicy);

    /// <summary>Requires an admin token (MFA completed).</summary>
    public static TBuilder RequireAdmin<TBuilder>(this TBuilder builder)
        where TBuilder : IEndpointConventionBuilder =>
        builder.RequireAuthorization(AdminPolicy);

    /// <summary>Requires an admin token carrying <paramref name="permission"/> (e.g. <c>shorts.review</c>).</summary>
    public static TBuilder RequirePermission<TBuilder>(this TBuilder builder, string permission)
        where TBuilder : IEndpointConventionBuilder =>
        builder.RequireAuthorization(policy => policy
            .AddAuthenticationSchemes(AdminScheme)
            .RequireAuthenticatedUser()
            .RequireClaim(PermissionClaimType, permission));
}
