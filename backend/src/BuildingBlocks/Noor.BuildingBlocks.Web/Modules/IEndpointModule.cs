using Microsoft.AspNetCore.Routing;
using Noor.BuildingBlocks.Infrastructure.Modules;

namespace Noor.BuildingBlocks.Web.Modules;

/// <summary>A module that exposes HTTP endpoints (ADR-006: minimal-API endpoint groups per module).</summary>
public interface IEndpointModule : IModule
{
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
