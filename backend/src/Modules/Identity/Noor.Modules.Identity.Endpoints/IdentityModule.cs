using System.Reflection;
using Microsoft.AspNetCore.Authentication.JwtBearer;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Routing;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.DependencyInjection.Extensions;
using Microsoft.Extensions.Options;
using Microsoft.IdentityModel.JsonWebTokens;
using Noor.BuildingBlocks.Web.Modules;
using Noor.BuildingBlocks.Web.Security;
using Noor.Modules.Identity.Application;
using Noor.Modules.Identity.Application.Abstractions;
using Noor.Modules.Identity.Infrastructure;
using Noor.Modules.Identity.Infrastructure.Tokens;

namespace Noor.Modules.Identity.Endpoints;

/// <summary>
/// Identity &amp; Authentication module (ARCHITECTURE §3, AUTHENTICATION.md). Owns the <c>identity</c> schema,
/// the JWT bearer schemes and the shared authorization policies.
/// </summary>
public sealed class IdentityModule : IEndpointModule
{
    public const string Schema = "identity";

    public string Name => Schema;

    public IReadOnlyCollection<Assembly> HandlerAssemblies { get; } =
        [Application.AssemblyReference.Assembly, Infrastructure.AssemblyReference.Assembly];

    public void AddServices(IServiceCollection services, IConfiguration configuration)
    {
        services.AddIdentityApplication();
        services.AddIdentityInfrastructure(configuration);
        services.TryAddScoped<IClientInfo, NoClientInfo>();
    }

    public void AddEndpointServices(IServiceCollection services, IConfiguration configuration)
    {
        services.Replace(ServiceDescriptor.Scoped<IClientInfo, HttpClientInfo>());

        services.AddAuthentication(NoorAuthorization.MobileScheme)
            .AddJwtBearer(NoorAuthorization.MobileScheme, options => options.MapInboundClaims = false)
            .AddJwtBearer(NoorAuthorization.AdminScheme, options => options.MapInboundClaims = false);

        services.AddOptions<JwtBearerOptions>(NoorAuthorization.MobileScheme)
            .Configure<JwtSigningKey, IOptions<IdentityModuleOptions>>((options, key, identity) =>
                options.TokenValidationParameters = JwtTokenIssuer.ValidationParameters(key, identity.Value.Jwt, IdentityAudiences.Mobile));

        services.AddOptions<JwtBearerOptions>(NoorAuthorization.AdminScheme)
            .Configure<JwtSigningKey, IOptions<IdentityModuleOptions>>((options, key, identity) =>
            {
                options.TokenValidationParameters = JwtTokenIssuer.ValidationParameters(key, identity.Value.Jwt, IdentityAudiences.Admin);
                options.Events = new JwtBearerEvents { OnTokenValidated = ValidateAdminSecurityStampAsync };
            });

        services.AddAuthorizationBuilder()
            .AddPolicy(NoorAuthorization.RegisteredPolicy, policy => policy
                .AddAuthenticationSchemes(NoorAuthorization.MobileScheme)
                .RequireAuthenticatedUser())
            .AddPolicy(NoorAuthorization.AdminPolicy, policy => policy
                .AddAuthenticationSchemes(NoorAuthorization.AdminScheme)
                .RequireAuthenticatedUser()
                .RequireClaim("amr", "mfa"));
    }

    public void MapEndpoints(IEndpointRouteBuilder endpoints)
    {
        MobileAuthEndpoints.Map(endpoints);
        AdminAuthEndpoints.Map(endpoints);
    }

    /// <summary>
    /// Admin tokens are checked against the current security stamp on every request, so role changes,
    /// suspensions and logout-all take effect immediately (AUTHENTICATION §4.3).
    /// </summary>
    private static async Task ValidateAdminSecurityStampAsync(TokenValidatedContext context)
    {
        var services = context.HttpContext.RequestServices;
        var principal = context.Principal;
        if (!Guid.TryParse(principal?.FindFirst(JwtRegisteredClaimNames.Sub)?.Value, out var userId))
        {
            context.Fail("Missing subject.");
            return;
        }

        var account = await services.GetRequiredService<IUserAccounts>().FindByIdAsync(userId, context.HttpContext.RequestAborted);
        var tokens = services.GetRequiredService<ITokenIssuer>();
        if (account is not { IsActive: true }
            || principal!.FindFirst(JwtTokenIssuer.SecurityStampClaim)?.Value != tokens.HashSecurityStamp(account.SecurityStamp))
        {
            context.Fail("Session is no longer valid.");
        }
    }
}

/// <summary>Outside HTTP requests (Worker) there is no caller network information.</summary>
internal sealed class NoClientInfo : IClientInfo
{
    public string? IpAddress => null;

    public string? UserAgent => null;
}

internal sealed class HttpClientInfo(IHttpContextAccessor accessor) : IClientInfo
{
    public string? IpAddress => accessor.HttpContext?.Connection.RemoteIpAddress?.ToString();

    public string? UserAgent => accessor.HttpContext?.Request.Headers.UserAgent.ToString() is { Length: > 0 } agent ? agent : null;
}
