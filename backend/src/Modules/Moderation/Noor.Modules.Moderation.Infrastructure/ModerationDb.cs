using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Design;
using Noor.BuildingBlocks.Infrastructure.Persistence;
using Noor.Modules.Moderation.Domain;

namespace Noor.Modules.Moderation.Infrastructure;

/// <summary>The Moderation module's DbContext: schema <c>moderation</c> (DATABASE_DESIGN §3, ADR-044).</summary>
public sealed class ModerationDb(DbContextOptions<ModerationDb> options) : ModuleDbContext(options)
{
    public const string SchemaName = "moderation";

    public override string Schema => SchemaName;

    public DbSet<ReportCase> Cases => Set<ReportCase>();

    public DbSet<Report> Reports => Set<Report>();

    protected override void OnModelCreating(ModelBuilder modelBuilder)
    {
        base.OnModelCreating(modelBuilder);

        modelBuilder.Entity<ReportCase>(reportCase =>
        {
            reportCase.ToTable("ReportCases");
            reportCase.HasKey(c => c.Id);
            reportCase.Property(c => c.Id).ValueGeneratedNever();
            reportCase.Property(c => c.TargetType).HasMaxLength(20).IsRequired();
            // One open case per target. The target belongs to another module: no cross-schema foreign key (rule 6).
            reportCase.HasIndex(c => new { c.TargetType, c.TargetId }).IsUnique().HasFilter("[ResolvedAt] IS NULL");
            // The review queue: most urgent first, then oldest.
            reportCase.HasIndex(c => new { c.HighestPriority, c.OpenedAt }).IsDescending(true, false).HasFilter("[ResolvedAt] IS NULL");
        });

        modelBuilder.Entity<Report>(report =>
        {
            report.ToTable("Reports");
            report.HasKey(r => r.Id);
            report.Property(r => r.Id).ValueGeneratedNever();
            report.Property(r => r.Reason).HasMaxLength(60).IsRequired();
            report.Property(r => r.Details).HasMaxLength(Report.DetailsLength);
            report.Property(r => r.LinkUrl).HasMaxLength(Report.LinkLength);
            report.HasIndex(r => new { r.CaseId, r.ReporterUserId }).IsUnique();
            report.HasOne<ReportCase>().WithMany().HasForeignKey(r => r.CaseId).OnDelete(DeleteBehavior.Restrict);
        });
    }
}

/// <summary>Lets <c>dotnet ef</c> create migrations without starting a host.</summary>
internal sealed class ModerationDbDesignFactory : IDesignTimeDbContextFactory<ModerationDb>
{
    public ModerationDb CreateDbContext(string[] args) => new(new DbContextOptionsBuilder<ModerationDb>()
        .UseSqlServer("Server=(localdb)\\MSSQLLocalDB;Database=NoorDesign;Trusted_Connection=True;TrustServerCertificate=True",
            sql => sql.MigrationsHistoryTable("__EFMigrationsHistory", ModerationDb.SchemaName))
        .Options);
}
