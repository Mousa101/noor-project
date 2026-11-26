using System.Security.Claims;
using MediatR;
using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Routing;
using Microsoft.IdentityModel.JsonWebTokens;
using Noor.BuildingBlocks.Web.Http;
using Noor.BuildingBlocks.Web.Modules;
using Noor.BuildingBlocks.Web.Security;
using Noor.Modules.Identity.Application.Mobile;
using Noor.Modules.Identity.Application.Sessions;
using Noor.Modules.Identity.Infrastructure.Tokens;

namespace Noor.Modules.Identity.Endpoints;

public sealed record RegisterRequest(string Email, string Password, string DisplayName);

public sealed record LoginRequest(string Email, string Password);

public sealed record GoogleLoginRequest(string IdToken);

public sealed record RefreshRequest(string RefreshToken);

public sealed record UserResponse(Guid Id, string Email, string DisplayName, bool EmailConfirmed);

/// <summary>Session returned to the mobile app. The refresh token is stored in the Android Keystore.</summary>
public sealed record MobileSessionResponse(
    string AccessToken,
    DateTime AccessTokenExpiresAt,
    string RefreshToken,
    DateTime RefreshTokenExpiresAt,
    UserResponse User)
{
    internal static MobileSessionResponse From(AuthSession session) => new(
        session.AccessToken,
        session.AccessTokenExpiresAtUtc,
        session.RefreshToken,
        session.RefreshTokenExpiresAtUtc,
        new UserResponse(session.Account.Id, session.Account.Email, session.Account.DisplayName, session.Account.EmailConfirmed));
}

/// <summary><c>/api/v1/auth</c> (API_CONTRACTS §2, screen 31). Guests never call these; the app works without them.</summary>
internal static class MobileAuthEndpoints
{
    public static void Map(IEndpointRouteBuilder endpoints)
    {
        var auth = endpoints.MapGroup($"{ApiRoutes.Mobile}/auth").WithTags("Auth");

        auth.MapPost("/register", async (RegisterRequest request, ISender sender, CancellationToken ct) =>
                (await sender.Send(new RegisterCommand(request.Email, request.Password, request.DisplayName), ct))
                .Match(session => TypedResults.Created((string?)null, MobileSessionResponse.From(session))))
            .RequireRateLimiting(NoorRateLimits.Auth)
            .Produces<MobileSessionResponse>(StatusCodes.Status201Created)
            .ProducesValidationProblem()
            .ProducesProblem(StatusCodes.Status409Conflict);

        auth.MapPost("/login", async (LoginRequest request, ISender sender, CancellationToken ct) =>
                (await sender.Send(new LoginCommand(request.Email, request.Password), ct))
                .Match(session => TypedResults.Ok(MobileSessionResponse.From(session))))
            .RequireRateLimiting(NoorRateLimits.Auth)
            .Produces<MobileSessionResponse>()
            .ProducesProblem(StatusCodes.Status401Unauthorized)
            .ProducesProblem(StatusCodes.Status429TooManyRequests);

        auth.MapPost("/external/google", async (GoogleLoginRequest request, ISender sender, CancellationToken ct) =>
                (await sender.Send(new LoginWithGoogleCommand(request.IdToken), ct))
                .Match(session => TypedResults.Ok(MobileSessionResponse.From(session))))
            .RequireRateLimiting(NoorRateLimits.Auth)
            .Produces<MobileSessionResponse>()
            .ProducesProblem(StatusCodes.Status401Unauthorized);

        auth.MapPost("/refresh", async (RefreshRequest request, ISender sender, CancellationToken ct) =>
                (await sender.Send(new RefreshCommand(request.RefreshToken), ct))
                .Match(session => TypedResults.Ok(MobileSessionResponse.From(session))))
            .RequireRateLimiting(NoorRateLimits.Auth)
            .Produces<MobileSessionResponse>()
            .ProducesProblem(StatusCodes.Status401Unauthorized);

        auth.MapPost("/logout", async (ClaimsPrincipal user, ISender sender, CancellationToken ct) =>
                SessionId(user) is { } sessionId
                    ? (await sender.Send(new LogoutCommand(sessionId), ct)).ToNoContent()
                    : TypedResults.Unauthorized())
            .RequireRegisteredUser()
            .Produces(StatusCodes.Status204NoContent);

        auth.MapPost("/logout-all", async (ClaimsPrincipal user, ISender sender, CancellationToken ct) =>
                UserId(user) is { } userId
                    ? (await sender.Send(new LogoutAllCommand(userId), ct)).ToNoContent()
                    : TypedResults.Unauthorized())
            .RequireRegisteredUser()
            .Produces(StatusCodes.Status204NoContent);
    }

    internal static Guid? SessionId(ClaimsPrincipal user) =>
        Guid.TryParse(user.FindFirstValue(JwtTokenIssuer.SessionClaim), out var id) ? id : null;

    internal static Guid? UserId(ClaimsPrincipal user) =>
        Guid.TryParse(user.FindFirstValue(JwtRegisteredClaimNames.Sub), out var id) ? id : null;
}
