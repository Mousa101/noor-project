using System.Reflection;
using Microsoft.AspNetCore.Routing;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Noor.BuildingBlocks.Web.Modules;

namespace Noor.Modules.Identity.Endpoints;

/// <summary>
/// Identity &amp; Authentication module (ARCHITECTURE §3, AUTHENTICATION.md). Owns the <c>identity</c> schema.
/// </summary>
public sealed class IdentityModule : IEndpointModule
{
    public const string Schema = "identity";

    public string Name => Schema;

    public IReadOnlyCollection<Assembly> HandlerAssemblies { get; } =
        [Application.AssemblyReference.Assembly, Infrastructure.AssemblyReference.Assembly];

    public void AddServices(IServiceCollection services, IConfiguration configuration)
    {
        // Persistence, ASP.NET Core Identity and token services are registered in P1-T2.
    }

    public void MapEndpoints(IEndpointRouteBuilder endpoints)
    {
        // Auth endpoints (/api/v1/auth/*, /api/admin/v1/auth/*) are added in P1-T2.
    }
}
