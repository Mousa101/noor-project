using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Noor.BuildingBlocks.Infrastructure.Persistence;
using Noor.BuildingBlocks.Infrastructure.Startup;

namespace Noor.BuildingBlocks.Web;

public static class StartupTaskRunner
{
    /// <summary>Configuration flag. Enabled in Development and Testing; deployed environments run migration bundles from CI/CD.</summary>
    public const string MigrateOnStartupKey = "Database:MigrateOnStartup";

    /// <summary>Applies module migrations (when enabled), then runs every <see cref="IStartupTask"/> in order.</summary>
    public static async Task RunNoorStartupTasksAsync(this IServiceProvider services, IConfiguration configuration, CancellationToken cancellationToken)
    {
        ArgumentNullException.ThrowIfNull(configuration);

        if (configuration.GetValue<bool>(MigrateOnStartupKey))
        {
            await using var migrationScope = services.CreateAsyncScope();
            foreach (var database in migrationScope.ServiceProvider.GetServices<IModuleDatabase>())
            {
                await database.MigrateAsync(cancellationToken);
            }
        }

        await using var scope = services.CreateAsyncScope();
        foreach (var task in scope.ServiceProvider.GetServices<IStartupTask>().OrderBy(t => t.Order))
        {
            await task.ExecuteAsync(cancellationToken);
        }
    }
}
