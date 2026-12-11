using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.DependencyInjection.Extensions;
using Noor.BuildingBlocks.Infrastructure.Persistence;
using Noor.BuildingBlocks.Infrastructure.Startup;
using Noor.Modules.Creators.Application;
using Noor.Modules.Creators.Contracts;

namespace Noor.Modules.Creators.Infrastructure;

public static class CreatorsInfrastructureServices
{
    public static IServiceCollection AddCreatorsInfrastructure(this IServiceCollection services, IConfiguration configuration)
    {
        services.AddOptions<CreatorsDevSeedOptions>().Bind(configuration.GetSection(CreatorsDevSeedOptions.Section));
        services.AddModuleDbContext<CreatorsDb>(configuration, CreatorsDb.SchemaName);
        services.TryAddSingleton(TimeProvider.System);
        services.AddScoped<ICreatorStore, CreatorStore>();
        services.AddScoped<ICreatorDirectory, CreatorDirectory>();
        services.AddScoped<IStartupTask, CreatorsDevSeed>();
        return services;
    }
}
