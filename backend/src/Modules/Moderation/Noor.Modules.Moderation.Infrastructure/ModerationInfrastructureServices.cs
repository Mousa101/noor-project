using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.DependencyInjection.Extensions;
using Noor.BuildingBlocks.Infrastructure.Persistence;
using Noor.Modules.Moderation.Application;

namespace Noor.Modules.Moderation.Infrastructure;

public static class ModerationInfrastructureServices
{
    public static IServiceCollection AddModerationInfrastructure(this IServiceCollection services, IConfiguration configuration)
    {
        services.AddModuleDbContext<ModerationDb>(configuration, ModerationDb.SchemaName);
        services.TryAddSingleton(TimeProvider.System);
        services.AddScoped<IReportStore, ReportStore>();
        return services;
    }
}
