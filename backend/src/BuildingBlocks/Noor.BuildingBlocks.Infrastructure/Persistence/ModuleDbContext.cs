using Microsoft.EntityFrameworkCore;
using Noor.BuildingBlocks.Infrastructure.Outbox;

namespace Noor.BuildingBlocks.Infrastructure.Persistence;

/// <summary>
/// Contract every module DbContext fulfils: one SQL schema per module (ADR-007) with its own migrations
/// history and its own outbox table. Implemented by <see cref="ModuleDbContext"/>, or directly by contexts
/// that must derive from another base (for example ASP.NET Core Identity's).
/// </summary>
public interface IModuleDbContext
{
    /// <summary>The SQL schema owned by the module.</summary>
    string Schema { get; }

    DbSet<OutboxMessage> OutboxMessages { get; }

    Task<int> SaveChangesAsync(CancellationToken cancellationToken = default);
}

/// <summary>Default base DbContext for a module.</summary>
public abstract class ModuleDbContext(DbContextOptions options) : DbContext(options), IModuleDbContext
{
    public abstract string Schema { get; }

    public DbSet<OutboxMessage> OutboxMessages => Set<OutboxMessage>();

    protected override void OnModelCreating(ModelBuilder modelBuilder)
    {
        modelBuilder.ApplyModuleConventions(Schema);
        base.OnModelCreating(modelBuilder);
    }

    protected override void ConfigureConventions(ModelConfigurationBuilder configurationBuilder)
    {
        configurationBuilder.ApplyModuleConventions();
        base.ConfigureConventions(configurationBuilder);
    }
}

/// <summary>Shared model conventions, callable from any module DbContext.</summary>
public static class ModuleModelConventions
{
    public static ModelBuilder ApplyModuleConventions(this ModelBuilder modelBuilder, string schema)
    {
        ArgumentNullException.ThrowIfNull(modelBuilder);

        modelBuilder.HasDefaultSchema(schema);
        modelBuilder.ApplyConfiguration(new OutboxMessageConfiguration());
        return modelBuilder;
    }

    public static ModelConfigurationBuilder ApplyModuleConventions(this ModelConfigurationBuilder configurationBuilder)
    {
        ArgumentNullException.ThrowIfNull(configurationBuilder);

        // All timestamps are UTC datetime2(3) (DATABASE_DESIGN §1).
        configurationBuilder.Properties<DateTime>().HavePrecision(3);
        configurationBuilder.Properties<DateTimeOffset>().HavePrecision(3);
        return configurationBuilder;
    }
}
