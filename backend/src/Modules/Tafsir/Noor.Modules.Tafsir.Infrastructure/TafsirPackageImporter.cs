using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Hosting;
using Microsoft.Extensions.Logging;
using Microsoft.Extensions.Options;
using Noor.BuildingBlocks.Infrastructure.Startup;
using Noor.ContentImport;
using Noor.Modules.Tafsir.Application;
using Noor.Modules.Tafsir.Domain;

namespace Noor.Modules.Tafsir.Infrastructure;

/// <summary>Configuration section <c>Tafsir</c>.</summary>
public sealed class TafsirModuleOptions
{
    public const string Section = "Tafsir";

    /// <summary>
    /// Development import: a folder of sealed Tafsir packages (one sub-folder each). Empty disables the import.
    /// Production imports go through the two-person approval flow (ADR-010) instead.
    /// </summary>
    public string? ImportDirectory { get; set; }
}

/// <summary>
/// Imports every valid, not-yet-imported Tafsir package found in <see cref="TafsirModuleOptions.ImportDirectory"/>
/// (idempotent by package SHA-256). Each package is re-validated with the noor-content rules first, its book
/// must be in <see cref="TafsirCatalog"/>, and a new version replaces the book's previous rows in one transaction.
/// </summary>
internal sealed partial class TafsirPackageImporter(
    TafsirDb db,
    IOptions<TafsirModuleOptions> options,
    IHostEnvironment environment,
    TimeProvider clock,
    ILogger<TafsirPackageImporter> logger) : IStartupTask
{
    private const int BatchSize = 500;

    public int Order => 100;

    public async Task ExecuteAsync(CancellationToken cancellationToken)
    {
        if (string.IsNullOrWhiteSpace(options.Value.ImportDirectory))
        {
            return;
        }

        // Relative paths are resolved against the host's content root (development settings use a repo path).
        var root = Path.GetFullPath(options.Value.ImportDirectory, environment.ContentRootPath);
        if (!Directory.Exists(root))
        {
            return;
        }

        foreach (var dir in Directory.EnumerateDirectories(root).Order(StringComparer.Ordinal))
        {
            await ImportAsync(dir, cancellationToken);
        }
    }

    internal async Task<bool> ImportAsync(string dir, CancellationToken cancellationToken)
    {
        var report = PackageValidator.Validate(dir);
        if (!report.IsValid || report.Manifest is not { Kind: ContentKind.Tafsir } manifest || report.PackageSha256 is null)
        {
            LogSkipped(dir, report.Issues.Count(i => i.Severity == IssueSeverity.Error));
            return false;
        }

        var bookId = BookIdOf(manifest.PackageId);
        if (bookId is null || TafsirCatalog.Find(bookId) is null)
        {
            LogNotInCatalogue(manifest.PackageId);
            return false;
        }

        var existing = await db.Sources.AsNoTracking().FirstOrDefaultAsync(s => s.Id == bookId, cancellationToken);
        if (existing?.PackageSha256 == report.PackageSha256)
        {
            return false;
        }

        var book = manifest.Files.Single(f => f.Role == "book");
        var entries = manifest.Files.Single(f => f.Role == "entries");
        using var bookJson = JsonDocument.Parse(await File.ReadAllBytesAsync(Path.Combine(dir, book.Path), cancellationToken));

        var strategy = db.Database.CreateExecutionStrategy();
        await strategy.ExecuteAsync(async () =>
        {
            await using var tx = await db.Database.BeginTransactionAsync(cancellationToken);
            await db.Sources.Where(s => s.Id == bookId).ExecuteDeleteAsync(cancellationToken);
            db.Sources.Add(new TafsirSource
            {
                Id = bookId,
                NameArabic = bookJson.RootElement.GetProperty("nameArabic").GetString()!,
                Author = bookJson.RootElement.GetProperty("author").GetString()!,
                Attribution = manifest.Source.Attribution,
                LicenseUrl = manifest.Source.LicenseUrl ?? manifest.Source.Url,
                PackageId = manifest.PackageId,
                PackageVersion = manifest.Version,
                PackageSha256 = report.PackageSha256,
                ImportedAtUtc = clock.GetUtcNow().UtcDateTime,
            });
            await db.SaveChangesAsync(cancellationToken);

            var count = 0;
            foreach (var line in File.ReadLines(Path.Combine(dir, entries.Path)))
            {
                if (line.Length == 0)
                {
                    continue;
                }

                using var e = JsonDocument.Parse(line);
                db.Entries.Add(new TafsirEntry
                {
                    SourceId = bookId,
                    FromVerseId = e.RootElement.GetProperty("fromVerseId").GetInt32(),
                    ToVerseId = e.RootElement.GetProperty("toVerseId").GetInt32(),
                    Text = e.RootElement.GetProperty("text").GetString()!,
                });

                if (++count % BatchSize == 0)
                {
                    await db.SaveChangesAsync(cancellationToken);
                    db.ChangeTracker.Clear();
                }
            }

            await db.SaveChangesAsync(cancellationToken);
            db.ChangeTracker.Clear();
            await tx.CommitAsync(cancellationToken);
            LogImported(bookId, manifest.Version, count, report.PackageSha256);
        });

        return true;
    }

    /// <summary>"tafsir-ibn-kathir-ar" → "ibn-kathir" (package ids from tools/tafsir).</summary>
    internal static string? BookIdOf(string packageId) =>
        packageId.StartsWith("tafsir-", StringComparison.Ordinal) && packageId.EndsWith("-ar", StringComparison.Ordinal)
            ? packageId["tafsir-".Length..^"-ar".Length]
            : null;

    [LoggerMessage(Level = LogLevel.Warning, Message = "Tafsir import skipped {Directory}: not a valid Tafsir package ({Errors} errors)")]
    private partial void LogSkipped(string directory, int errors);

    [LoggerMessage(Level = LogLevel.Warning, Message = "Tafsir import skipped {PackageId}: the book is not in the catalogue")]
    private partial void LogNotInCatalogue(string packageId);

    [LoggerMessage(Level = LogLevel.Information, Message = "Imported tafsir {Book} v{Version}: {Count} entries (package {Sha256})")]
    private partial void LogImported(string book, string version, int count, string sha256);
}
