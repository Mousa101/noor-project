using System.Security.Claims;
using MediatR;
using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Http.HttpResults;
using Microsoft.AspNetCore.Routing;
using Noor.BuildingBlocks.Web.Http;
using Noor.BuildingBlocks.Web.Modules;
using Noor.BuildingBlocks.Web.Security;
using Noor.Modules.Identity.Application.Abstractions;
using Noor.Modules.Identity.Application.Admin;
using Noor.Modules.Identity.Application.Mobile;
using Noor.Modules.Identity.Application.Sessions;
using Noor.Modules.Identity.Domain;

namespace Noor.Modules.Identity.Endpoints;

public sealed record AdminLoginRequest(string Email, string Password);

/// <summary><c>Stage</c> is <c>setup</c> (enrol an authenticator first) or <c>verify</c> (enter a code).</summary>
public sealed record AdminLoginResponse(string Stage, string MfaToken);

public sealed record AdminMfaSetupRequest(string MfaToken);

public sealed record AdminMfaVerifyRequest(string MfaToken, string Code);

public sealed record AdminUserResponse(Guid Id, string Email, string DisplayName, IReadOnlyList<string> Roles, IReadOnlyList<string> Permissions);

/// <summary>Admin session. The refresh token is never in the body: it is set as an HttpOnly cookie.</summary>
public sealed record AdminSessionResponse(string AccessToken, DateTime AccessTokenExpiresAt, AdminUserResponse Admin);

/// <summary><c>/api/admin/v1/auth</c> — two-step sign-in with mandatory TOTP MFA (ADR-018).</summary>
internal static class AdminAuthEndpoints
{
    public const string RefreshCookie = "noor_admin_rt";

    /// <summary>
    /// Required on cookie-authenticated refresh. Browsers cannot add custom headers to cross-site form posts,
    /// so together with SameSite=Strict this blocks CSRF against the refresh endpoint.
    /// </summary>
    public const string CsrfHeader = "X-Noor-Admin";

    private const string CookiePath = ApiRoutes.Admin + "/auth";

    public static void Map(IEndpointRouteBuilder endpoints)
    {
        var auth = endpoints.MapGroup(CookiePath).WithTags("Admin Auth");

        auth.MapPost("/login", async (AdminLoginRequest request, ISender sender, CancellationToken ct) =>
                (await sender.Send(new AdminLoginCommand(request.Email, request.Password), ct))
                .Match(result => TypedResults.Ok(new AdminLoginResponse(
                    result.Stage == MfaStage.Setup ? "setup" : "verify", result.MfaToken))))
            .RequireRateLimiting(NoorRateLimits.Auth)
            .Produces<AdminLoginResponse>()
            .ProducesProblem(StatusCodes.Status401Unauthorized);

        auth.MapPost("/mfa/setup", async (AdminMfaSetupRequest request, ISender sender, CancellationToken ct) =>
                (await sender.Send(new AdminMfaSetupCommand(request.MfaToken), ct)).ToOk())
            .RequireRateLimiting(NoorRateLimits.Auth)
            .Produces<AdminMfaSetup>()
            .ProducesProblem(StatusCodes.Status401Unauthorized);

        auth.MapPost("/mfa/verify", async (AdminMfaVerifyRequest request, ISender sender, HttpContext http, CancellationToken ct) =>
                (await sender.Send(new AdminMfaVerifyCommand(request.MfaToken, request.Code), ct))
                .Match(session => IssueSession(http, session)))
            .RequireRateLimiting(NoorRateLimits.Auth)
            .Produces<AdminSessionResponse>()
            .ProducesProblem(StatusCodes.Status401Unauthorized);

        auth.MapPost("/refresh", async (ISender sender, HttpContext http, CancellationToken ct) =>
            {
                if (!http.Request.Headers.ContainsKey(CsrfHeader)
                    || !http.Request.Cookies.TryGetValue(RefreshCookie, out var refreshToken)
                    || string.IsNullOrEmpty(refreshToken))
                {
                    return IdentityErrors.InvalidRefreshToken.ToProblem();
                }

                var result = await sender.Send(new AdminRefreshCommand(refreshToken), ct);
                if (result.IsFailure)
                {
                    http.Response.Cookies.Delete(RefreshCookie, CookieOptions(http, DateTimeOffset.UnixEpoch));
                }

                return result.Match(session => IssueSession(http, session));
            })
            .RequireRateLimiting(NoorRateLimits.Auth)
            .Produces<AdminSessionResponse>()
            .ProducesProblem(StatusCodes.Status401Unauthorized);

        auth.MapPost("/logout", async (ClaimsPrincipal user, ISender sender, HttpContext http, CancellationToken ct) =>
            {
                http.Response.Cookies.Delete(RefreshCookie, CookieOptions(http, DateTimeOffset.UnixEpoch));
                return MobileAuthEndpoints.SessionId(user) is { } sessionId
                    ? (await sender.Send(new LogoutCommand(sessionId), ct)).ToNoContent()
                    : TypedResults.NoContent();
            })
            .RequireAdmin()
            .Produces(StatusCodes.Status204NoContent);

        auth.MapGet("/me", async (ClaimsPrincipal user, ISender sender, CancellationToken ct) =>
                MobileAuthEndpoints.UserId(user) is { } userId
                    ? (await sender.Send(new GetAdminProfileQuery(userId), ct))
                        .Match(p => TypedResults.Ok(new AdminUserResponse(p.Id, p.Email, p.DisplayName, p.Roles, p.Permissions)))
                    : TypedResults.Unauthorized())
            .RequireAdmin()
            .Produces<AdminUserResponse>();
    }

    private static Ok<AdminSessionResponse> IssueSession(HttpContext http, AuthSession session)
    {
        http.Response.Cookies.Append(RefreshCookie, session.RefreshToken, CookieOptions(http, session.RefreshTokenExpiresAtUtc));
        return TypedResults.Ok(new AdminSessionResponse(
            session.AccessToken,
            session.AccessTokenExpiresAtUtc,
            new AdminUserResponse(session.Account.Id, session.Account.Email, session.Account.DisplayName, session.Roles, session.Permissions)));
    }

    private static CookieOptions CookieOptions(HttpContext http, DateTimeOffset expires) => new()
    {
        HttpOnly = true,
        Secure = true,
        SameSite = SameSiteMode.Strict,
        Path = CookiePath,
        Expires = expires,
        IsEssential = true,
    };
}
