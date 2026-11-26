using Microsoft.EntityFrameworkCore;
using Noor.BuildingBlocks.Infrastructure.Outbox;

namespace Noor.BuildingBlocks.Infrastructure.Persistence;

/// <summary>
/// Base DbContext for a module. Each module owns exactly one SQL schema (ADR-007) with its own migrations
/// history and its own outbox table. Cross-schema foreign keys are not allowed.
/// </summary>
public abstract class ModuleDbContext(DbContextOptions options) : DbContext(options)
{
    /// <summary>The SQL schema owned by this module.</summary>
    public abstract string Schema { get; }

    public DbSet<OutboxMessage> OutboxMessages => Set<OutboxMessage>();

    protected override void OnModelCreating(ModelBuilder modelBuilder)
    {
        ArgumentNullException.ThrowIfNull(modelBuilder);

        modelBuilder.HasDefaultSchema(Schema);
        modelBuilder.ApplyConfiguration(new OutboxMessageConfiguration());
        base.OnModelCreating(modelBuilder);
    }

    protected override void ConfigureConventions(ModelConfigurationBuilder configurationBuilder)
    {
        ArgumentNullException.ThrowIfNull(configurationBuilder);

        // All timestamps are UTC datetime2(3) (DATABASE_DESIGN §1).
        configurationBuilder.Properties<DateTime>().HavePrecision(3);
        configurationBuilder.Properties<DateTimeOffset>().HavePrecision(3);
        base.ConfigureConventions(configurationBuilder);
    }
}
