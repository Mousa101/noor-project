using System.Reflection;
using FluentValidation;
using Microsoft.Extensions.DependencyInjection;
using Noor.BuildingBlocks.Application.Behaviors;

namespace Noor.BuildingBlocks.Application;

public static class ApplicationServiceCollectionExtensions
{
    /// <summary>
    /// Registers MediatR with the NOOR pipeline (logging, then validation) and the validators found in
    /// <paramref name="moduleAssemblies"/>. Call once from a host with every module's handler assemblies.
    /// </summary>
    public static IServiceCollection AddNoorApplication(this IServiceCollection services, params Assembly[] moduleAssemblies)
    {
        services.AddMediatR(cfg =>
        {
            cfg.RegisterServicesFromAssemblies(moduleAssemblies);
            cfg.AddOpenBehavior(typeof(LoggingBehavior<,>));
            cfg.AddOpenBehavior(typeof(ValidationBehavior<,>));
        });

        services.AddValidatorsFromAssemblies(moduleAssemblies, includeInternalTypes: true);
        return services;
    }
}
