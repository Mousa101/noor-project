using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Design;
using Noor.BuildingBlocks.Infrastructure.Persistence;
using Noor.Modules.Tafsir.Domain;

namespace Noor.Modules.Tafsir.Infrastructure;

/// <summary>The Tafsir module's DbContext: schema <c>tafsir</c> (DATABASE_DESIGN §3, ADR-038).</summary>
public sealed class TafsirDb(DbContextOptions<TafsirDb> options) : ModuleDbContext(options)
{
    public const string SchemaName = "tafsir";

    public override string Schema => SchemaName;

    public DbSet<TafsirSource> Sources => Set<TafsirSource>();

    public DbSet<TafsirEntry> Entries => Set<TafsirEntry>();

    protected override void OnModelCreating(ModelBuilder modelBuilder)
    {
        base.OnModelCreating(modelBuilder);

        modelBuilder.Entity<TafsirSource>(source =>
        {
            source.ToTable("Sources");
            source.HasKey(s => s.Id);
            source.Property(s => s.Id).HasMaxLength(32);
            source.Property(s => s.NameArabic).HasMaxLength(200).IsRequired();
            source.Property(s => s.Author).HasMaxLength(200).IsRequired();
            source.Property(s => s.Attribution).HasMaxLength(500).IsRequired();
            source.Property(s => s.LicenseUrl).HasMaxLength(500).IsRequired();
            source.Property(s => s.PackageId).HasMaxLength(64).IsRequired();
            source.Property(s => s.PackageVersion).HasMaxLength(32).IsRequired();
            source.Property(s => s.PackageSha256).HasMaxLength(64).IsFixedLength().IsRequired();
        });

        modelBuilder.Entity<TafsirEntry>(entry =>
        {
            entry.ToTable("Entries", t => t.HasCheckConstraint(
                "CK_Entries_VerseRange", "[FromVerseId] >= 1 AND [ToVerseId] >= [FromVerseId] AND [ToVerseId] <= 6236"));
            entry.HasKey(e => e.Id);
            entry.Property(e => e.SourceId).HasMaxLength(32).IsRequired();
            entry.Property(e => e.Text).IsRequired();
            // Verse lookup: the last entry starting at or before the verse (ranges never overlap within a book).
            entry.HasIndex(e => new { e.SourceId, e.FromVerseId }).IsUnique().IncludeProperties(e => e.ToVerseId);
            entry.HasOne<TafsirSource>().WithMany().HasForeignKey(e => e.SourceId).OnDelete(DeleteBehavior.Cascade);
        });
    }
}

/// <summary>Lets <c>dotnet ef</c> create migrations without starting a host.</summary>
internal sealed class TafsirDbDesignFactory : IDesignTimeDbContextFactory<TafsirDb>
{
    public TafsirDb CreateDbContext(string[] args) => new(new DbContextOptionsBuilder<TafsirDb>()
        .UseSqlServer("Server=(localdb)\\MSSQLLocalDB;Database=NoorDesign;Trusted_Connection=True;TrustServerCertificate=True",
            sql => sql.MigrationsHistoryTable("__EFMigrationsHistory", TafsirDb.SchemaName))
        .Options);
}
