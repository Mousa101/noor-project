namespace Noor.BuildingBlocks.Infrastructure.Startup;

/// <summary>
/// Idempotent work the API host runs once at startup, in ascending <see cref="Order"/>, each in its own
/// DI scope. Database migrations run first (order 0) when <c>Database:MigrateOnStartup</c> is enabled.
/// </summary>
public interface IStartupTask
{
    int Order { get; }

    Task ExecuteAsync(CancellationToken cancellationToken);
}
