using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Design;
using Noor.BuildingBlocks.Infrastructure.Persistence;
using Noor.Modules.Shorts.Domain;

namespace Noor.Modules.Shorts.Infrastructure;

/// <summary>The Shorts module's DbContext: schema <c>shorts</c> (DATABASE_DESIGN §3, ADR-041). No video bytes here.</summary>
public sealed class ShortsDb(DbContextOptions<ShortsDb> options) : ModuleDbContext(options)
{
    public const string SchemaName = "shorts";

    public override string Schema => SchemaName;

    public DbSet<Short> Shorts => Set<Short>();

    public DbSet<ShortRevision> Revisions => Set<ShortRevision>();

    public DbSet<MediaAsset> Assets => Set<MediaAsset>();

    public DbSet<Series> Series => Set<Series>();

    public DbSet<SeriesItem> SeriesItems => Set<SeriesItem>();

    protected override void OnModelCreating(ModelBuilder modelBuilder)
    {
        base.OnModelCreating(modelBuilder);

        modelBuilder.Entity<Short>(s =>
        {
            s.ToTable("Shorts");
            s.HasKey(x => x.Id);
            s.Property(x => x.Status).HasConversion<string>().HasMaxLength(24);
            // The public feed (DATABASE_DESIGN §5): published, not restricted, newest first.
            s.HasIndex(x => new { x.Status, x.PublishedAt }).IncludeProperties(x => new { x.CreatorUserId, x.ViewCount });
            s.HasIndex(x => new { x.CreatorUserId, x.Status, x.PublishedAt });
            s.HasIndex(x => x.PickedAt).HasFilter("[PickedAt] IS NOT NULL");
            // The creator is a user of the Identity module: no cross-schema foreign key (CLAUDE.md rule 6).
        });

        modelBuilder.Entity<ShortRevision>(r =>
        {
            r.ToTable("ShortRevisions", t => t.HasCheckConstraint(
                "CK_ShortRevisions_VerseRange", "[FromVerseId] >= 1 AND [ToVerseId] >= [FromVerseId] AND [ToVerseId] <= 6236"));
            r.HasKey(x => x.Id);
            r.Property(x => x.Title).HasMaxLength(120).IsRequired();
            r.Property(x => x.Description).HasMaxLength(1000);
            r.Property(x => x.ReciterName).HasMaxLength(120);
            r.Property(x => x.Riwayah).HasMaxLength(40);
            r.Property(x => x.TopicCode).HasMaxLength(32);
            r.HasIndex(x => new { x.FromVerseId, x.ToVerseId });
            r.HasOne<Short>().WithMany().HasForeignKey(x => x.ShortId).OnDelete(DeleteBehavior.Cascade);
        });

        modelBuilder.Entity<MediaAsset>(a =>
        {
            a.ToTable("MediaAssets");
            a.HasKey(x => x.Id);
            a.Property(x => x.Kind).HasConversion<string>().HasMaxLength(16);
            a.Property(x => x.StorageKey).HasMaxLength(300).IsRequired();
            a.Property(x => x.ContentType).HasMaxLength(80).IsRequired();
            a.HasIndex(x => new { x.ShortId, x.Kind });
            a.HasOne<Short>().WithMany().HasForeignKey(x => x.ShortId).OnDelete(DeleteBehavior.Cascade);
        });

        modelBuilder.Entity<Series>(s =>
        {
            s.ToTable("Series");
            s.HasKey(x => x.Id);
            s.Property(x => x.Title).HasMaxLength(120).IsRequired();
            s.Property(x => x.Description).HasMaxLength(1000);
            s.Property(x => x.Badge).HasMaxLength(40);
            s.Property(x => x.TopicCode).HasMaxLength(32);
        });

        modelBuilder.Entity<SeriesItem>(i =>
        {
            i.ToTable("SeriesItems");
            i.HasKey(x => new { x.SeriesId, x.ShortId });
            i.HasIndex(x => new { x.SeriesId, x.Position }).IsUnique();
            i.HasOne<Series>().WithMany().HasForeignKey(x => x.SeriesId).OnDelete(DeleteBehavior.Cascade);
            i.HasOne<Short>().WithMany().HasForeignKey(x => x.ShortId).OnDelete(DeleteBehavior.Cascade);
        });
    }
}

/// <summary>Lets <c>dotnet ef</c> create migrations without starting a host.</summary>
internal sealed class ShortsDbDesignFactory : IDesignTimeDbContextFactory<ShortsDb>
{
    public ShortsDb CreateDbContext(string[] args) => new(new DbContextOptionsBuilder<ShortsDb>()
        .UseSqlServer("Server=(localdb)\\MSSQLLocalDB;Database=NoorDesign;Trusted_Connection=True;TrustServerCertificate=True",
            sql => sql.MigrationsHistoryTable("__EFMigrationsHistory", ShortsDb.SchemaName))
        .Options);
}
