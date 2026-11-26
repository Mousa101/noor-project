using Microsoft.AspNetCore.Routing;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Noor.BuildingBlocks.Infrastructure.Modules;

namespace Noor.BuildingBlocks.Web.Modules;

/// <summary>
/// A module that exposes HTTP endpoints (ADR-006: minimal-API endpoint groups per module). Only the API host
/// calls the members below; <see cref="IModule.AddServices"/> must stay host-neutral because the Worker runs it too.
/// </summary>
public interface IEndpointModule : IModule
{
    /// <summary>HTTP-only services: authentication schemes, authorization policies, request-scoped adapters.</summary>
    void AddEndpointServices(IServiceCollection services, IConfiguration configuration);

    void MapEndpoints(IEndpointRouteBuilder endpoints);
}

/// <summary>Versioned route prefixes (API_CONTRACTS §1).</summary>
public static class ApiRoutes
{
    /// <summary>Public and mobile API.</summary>
    public const string Mobile = "/api/v1";

    /// <summary>Admin web API. Separate audience and permission policies.</summary>
    public const string Admin = "/api/admin/v1";
}
