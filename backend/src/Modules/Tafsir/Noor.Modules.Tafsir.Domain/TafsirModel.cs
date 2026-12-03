using Noor.SharedKernel.Results;

namespace Noor.Modules.Tafsir.Domain;

/// <summary>
/// One imported tafsir book (<c>tafsir.Sources</c>, ADR-038). <see cref="Id"/> is the catalogue id ("ibn-kathir").
/// Written only by the content importer from a validated package; never edited at runtime (ADR-010).
/// </summary>
public sealed class TafsirSource
{
    public required string Id { get; init; }
    public required string NameArabic { get; init; }
    public required string Author { get; init; }
    public required string Attribution { get; init; }
    public required string LicenseUrl { get; init; }
    public required string PackageId { get; init; }
    public required string PackageVersion { get; init; }

    /// <summary>SHA-256 of the package manifest (ContentPackages.Sha256): identifies exactly what was imported.</summary>
    public required string PackageSha256 { get; init; }

    public required DateTime ImportedAtUtc { get; init; }
}

/// <summary>
/// Commentary on the verse range <see cref="FromVerseId"/>–<see cref="ToVerseId"/> (frozen VerseIds, 1–6236):
/// books often explain several ayahs together (<c>tafsir.Entries</c>).
/// </summary>
public sealed class TafsirEntry
{
    public long Id { get; init; }
    public required string SourceId { get; init; }
    public required int FromVerseId { get; init; }
    public required int ToVerseId { get; init; }
    public required string Text { get; init; }
}

public static class TafsirErrors
{
    public const int VerseCount = 6236;

    public static readonly Error UnknownSource = Error.NotFound("tafsir.unknown_source", "This tafsir book is not in the catalogue.");
    public static readonly Error SourceUnavailable = Error.NotFound("tafsir.source_unavailable", "This tafsir book has not been imported yet.");
    public static readonly Error NoEntry = Error.NotFound("tafsir.no_entry", "This book has no commentary on this verse.");
    public static readonly Error InvalidVerse = Error.Validation(new Dictionary<string, string[]>
    {
        ["verseId"] = ["verseId must be between 1 and 6236."],
    });
}
