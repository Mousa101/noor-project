using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Routing;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.DependencyInjection.Extensions;
using Noor.BuildingBlocks.Application;
using Noor.BuildingBlocks.Application.Abstractions;
using Noor.BuildingBlocks.Infrastructure.Modules;
using Noor.BuildingBlocks.Web.Http;
using Noor.BuildingBlocks.Web.Modules;

namespace Noor.BuildingBlocks.Web;

public static class NoorWebServiceCollectionExtensions
{
    /// <summary>
    /// Registers the shared building blocks and every module: MediatR pipeline over all module handler
    /// assemblies, then each module's own services. Used by both hosts.
    /// </summary>
    public static IServiceCollection AddNoorModules(
        this IServiceCollection services,
        IConfiguration configuration,
        IReadOnlyCollection<IModule> modules)
    {
        ArgumentNullException.ThrowIfNull(modules);

        services.TryAddSingleton(TimeProvider.System);
        services.AddHttpContextAccessor();
        services.AddScoped<ICurrentUser, HttpCurrentUser>();
        services.AddNoorApplication([.. modules.SelectMany(m => m.HandlerAssemblies).Distinct()]);

        foreach (var module in modules)
        {
            module.AddServices(services, configuration);
        }

        return services;
    }

    /// <summary>Registers the HTTP-only services of every <see cref="IEndpointModule"/>. API host only.</summary>
    public static IServiceCollection AddNoorEndpointModules(
        this IServiceCollection services,
        IConfiguration configuration,
        IReadOnlyCollection<IModule> modules)
    {
        ArgumentNullException.ThrowIfNull(modules);

        foreach (var module in modules.OfType<IEndpointModule>())
        {
            module.AddEndpointServices(services, configuration);
        }

        return services;
    }

    /// <summary>Maps the endpoints of every <see cref="IEndpointModule"/>.</summary>
    public static IEndpointRouteBuilder MapNoorModules(this IEndpointRouteBuilder endpoints, IEnumerable<IModule> modules)
    {
        foreach (var module in modules.OfType<IEndpointModule>())
        {
            module.MapEndpoints(endpoints);
        }

        return endpoints;
    }

    /// <summary>Adds correlation ids. Call early in the pipeline, before request logging.</summary>
    public static IApplicationBuilder UseNoorCorrelationId(this IApplicationBuilder app) =>
        app.UseMiddleware<CorrelationIdMiddleware>();
}
