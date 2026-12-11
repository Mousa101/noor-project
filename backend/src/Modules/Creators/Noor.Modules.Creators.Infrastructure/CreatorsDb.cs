using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Design;
using Noor.BuildingBlocks.Infrastructure.Persistence;
using Noor.Modules.Creators.Domain;

namespace Noor.Modules.Creators.Infrastructure;

/// <summary>The Creators module's DbContext: schema <c>creators</c> (DATABASE_DESIGN §3, ADR-041).</summary>
public sealed class CreatorsDb(DbContextOptions<CreatorsDb> options) : ModuleDbContext(options)
{
    public const string SchemaName = "creators";

    public override string Schema => SchemaName;

    public DbSet<CreatorProfile> Profiles => Set<CreatorProfile>();

    public DbSet<Follow> Follows => Set<Follow>();

    protected override void OnModelCreating(ModelBuilder modelBuilder)
    {
        base.OnModelCreating(modelBuilder);

        modelBuilder.Entity<CreatorProfile>(profile =>
        {
            profile.ToTable("CreatorProfiles", t => t.HasCheckConstraint("CK_CreatorProfiles_FollowerCount", "[FollowerCount] >= 0"));
            profile.HasKey(p => p.UserId);
            profile.Property(p => p.UserId).ValueGeneratedNever();
            profile.Property(p => p.Handle).HasMaxLength(40).IsRequired();
            profile.HasIndex(p => p.Handle).IsUnique();
            profile.Property(p => p.DisplayName).HasMaxLength(80).IsRequired();
            profile.Property(p => p.Headline).HasMaxLength(160);
            profile.Property(p => p.Bio).HasMaxLength(1000);
        });

        modelBuilder.Entity<Follow>(follow =>
        {
            follow.ToTable("Follows");
            follow.HasKey(f => new { f.FollowerUserId, f.CreatorUserId });
            // "Who follows this creator" (notify-on-publish fan-out); the PK already serves "whom do I follow".
            follow.HasIndex(f => f.CreatorUserId);
            // A follower is a user of the Identity module: no cross-schema foreign key (CLAUDE.md rule 6).
            follow.HasOne<CreatorProfile>().WithMany().HasForeignKey(f => f.CreatorUserId).OnDelete(DeleteBehavior.Cascade);
        });
    }
}

/// <summary>Lets <c>dotnet ef</c> create migrations without starting a host.</summary>
internal sealed class CreatorsDbDesignFactory : IDesignTimeDbContextFactory<CreatorsDb>
{
    public CreatorsDb CreateDbContext(string[] args) => new(new DbContextOptionsBuilder<CreatorsDb>()
        .UseSqlServer("Server=(localdb)\\MSSQLLocalDB;Database=NoorDesign;Trusted_Connection=True;TrustServerCertificate=True",
            sql => sql.MigrationsHistoryTable("__EFMigrationsHistory", CreatorsDb.SchemaName))
        .Options);
}
