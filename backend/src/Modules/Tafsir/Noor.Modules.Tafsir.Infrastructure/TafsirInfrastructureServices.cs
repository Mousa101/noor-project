using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.DependencyInjection.Extensions;
using Noor.BuildingBlocks.Infrastructure.Persistence;
using Noor.BuildingBlocks.Infrastructure.Startup;
using Noor.Modules.Tafsir.Application;

namespace Noor.Modules.Tafsir.Infrastructure;

public static class TafsirInfrastructureServices
{
    public static IServiceCollection AddTafsirInfrastructure(this IServiceCollection services, IConfiguration configuration)
    {
        services.AddOptions<TafsirModuleOptions>().Bind(configuration.GetSection(TafsirModuleOptions.Section));
        services.AddModuleDbContext<TafsirDb>(configuration, TafsirDb.SchemaName);
        services.TryAddSingleton(TimeProvider.System);
        services.AddScoped<ITafsirStore, TafsirStore>();
        services.AddScoped<IStartupTask, TafsirPackageImporter>();
        return services;
    }
}
