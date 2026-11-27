namespace Noor.ContentImport;

/// <summary>Kinds of content package. Matches <c>ContentPackages.Kind</c> in DATABASE_DESIGN.md.</summary>
public enum ContentKind
{
    QuranText,
    Mushaf,
    Tafsir,
    Adhkar,
    Timings,
    Translation,
}

/// <summary>The <c>manifest.json</c> at the root of a content package (see FORMAT.md).</summary>
public sealed record PackageManifest
{
    public const string FileName = "manifest.json";
    public const string FormatName = "noor-content-package";
    public const int CurrentFormatVersion = 1;

    public required string Format { get; init; }
    public required int FormatVersion { get; init; }
    public required ContentKind Kind { get; init; }
    public required string PackageId { get; init; }
    public required string Version { get; init; }
    public string? Riwayah { get; init; }
    public string? Description { get; init; }
    public required ContentSource Source { get; init; }
    public required IReadOnlyList<PackageFile> Files { get; init; }
}

/// <summary>Provenance of the data. Matches <c>quran.ContentSources</c>.</summary>
public sealed record ContentSource
{
    public required string Name { get; init; }
    public string? Publisher { get; init; }
    public required string Url { get; init; }
    public required string License { get; init; }
    public string? LicenseUrl { get; init; }
    public required string Attribution { get; init; }
    public required DateOnly RetrievedAt { get; init; }
    public string? UpstreamVersion { get; init; }
}

/// <summary>One data file of the package, with its checksum.</summary>
public sealed record PackageFile
{
    public required string Path { get; init; }
    public required string Role { get; init; }
    public required string Sha256 { get; init; }
    public required long Bytes { get; init; }
}
