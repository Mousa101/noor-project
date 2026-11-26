using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Noor.BuildingBlocks.Infrastructure.Outbox;

namespace Noor.BuildingBlocks.Infrastructure.Persistence;

public static class PersistenceServiceCollectionExtensions
{
    /// <summary>The single SQL Server connection string shared by all module schemas.</summary>
    public const string ConnectionStringName = "Noor";

    public static string GetNoorConnectionString(this IConfiguration configuration) =>
        configuration.GetConnectionString(ConnectionStringName) is { Length: > 0 } value
            ? value
            : throw new InvalidOperationException($"Connection string '{ConnectionStringName}' is not configured.");

    /// <summary>
    /// Registers a module DbContext on the shared database, with the migrations history table inside the
    /// module's own schema, plus its outbox processor (Worker) and migrator (startup, when enabled).
    /// </summary>
    public static IServiceCollection AddModuleDbContext<TContext>(
        this IServiceCollection services,
        IConfiguration configuration,
        string schema)
        where TContext : DbContext, IModuleDbContext
    {
        var connectionString = configuration.GetNoorConnectionString();

        services.AddDbContext<TContext>(options => options.UseSqlServer(
            connectionString,
            sql =>
            {
                sql.MigrationsHistoryTable("__EFMigrationsHistory", schema);
                sql.EnableRetryOnFailure(maxRetryCount: 3);
            }));

        services.AddScoped<IOutboxProcessor, OutboxProcessor<TContext>>();
        services.AddScoped<IModuleDatabase, ModuleDatabase<TContext>>();
        return services;
    }
}

/// <summary>Applies a module's EF Core migrations.</summary>
public interface IModuleDatabase
{
    string Schema { get; }

    Task MigrateAsync(CancellationToken cancellationToken);
}

internal sealed class ModuleDatabase<TContext>(TContext context) : IModuleDatabase
    where TContext : DbContext, IModuleDbContext
{
    public string Schema => context.Schema;

    public Task MigrateAsync(CancellationToken cancellationToken) => context.Database.MigrateAsync(cancellationToken);
}
