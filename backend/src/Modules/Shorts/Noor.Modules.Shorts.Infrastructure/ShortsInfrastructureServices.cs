using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.DependencyInjection.Extensions;
using Noor.BuildingBlocks.Infrastructure.Persistence;
using Noor.BuildingBlocks.Infrastructure.Startup;
using Noor.Modules.Shorts.Application;
using Noor.Modules.Shorts.Contracts;

namespace Noor.Modules.Shorts.Infrastructure;

public static class ShortsInfrastructureServices
{
    public static IServiceCollection AddShortsInfrastructure(this IServiceCollection services, IConfiguration configuration)
    {
        services.AddOptions<LocalMediaOptions>().Bind(configuration.GetSection(LocalMediaOptions.Section));
        services.AddOptions<ShortsDevSeedOptions>().Bind(configuration.GetSection(ShortsDevSeedOptions.Section));
        services.AddModuleDbContext<ShortsDb>(configuration, ShortsDb.SchemaName);
        services.TryAddSingleton(TimeProvider.System);
        services.AddMemoryCache();
        services.AddSingleton<LocalMediaStore>();
        services.AddSingleton<IMediaLinks>(sp => sp.GetRequiredService<LocalMediaStore>());
        services.AddSingleton<IViewDeduplicator, MemoryViewDeduplicator>();
        services.AddScoped<IPublishedShorts, PublishedShortsStore>();
        services.AddScoped<ShortCards>();
        services.AddScoped<ICreatorShortStats, CreatorShortStats>();
        services.AddScoped<IShortDirectory, ShortDirectory>();
        services.AddScoped<IStartupTask, ShortsDevSeed>();
        return services;
    }
}
