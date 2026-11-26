using System.Security.Claims;
using Microsoft.AspNetCore.Http;
using Noor.BuildingBlocks.Application.Abstractions;

namespace Noor.BuildingBlocks.Web.Http;

/// <summary><see cref="ICurrentUser"/> backed by the authenticated principal of the current HTTP request.</summary>
public sealed class HttpCurrentUser(IHttpContextAccessor accessor) : ICurrentUser
{
    /// <summary>Claim type that carries one granted admin permission (AUTHENTICATION §7).</summary>
    public const string PermissionClaimType = "perm";

    private ClaimsPrincipal? Principal => accessor.HttpContext?.User;

    public bool IsAuthenticated => Principal?.Identity?.IsAuthenticated == true;

    public Guid? UserId
    {
        get
        {
            var subject = Principal?.FindFirstValue(ClaimTypes.NameIdentifier) ?? Principal?.FindFirstValue("sub");
            return IsAuthenticated && Guid.TryParse(subject, out var id) ? id : null;
        }
    }

    public bool HasPermission(string permission) =>
        IsAuthenticated && Principal!.HasClaim(PermissionClaimType, permission);
}
