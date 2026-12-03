namespace Noor.ContentImport;

public enum IssueSeverity
{
    Warning,
    Error,
}

/// <param name="Code">Stable rule code (see <see cref="IssueCodes"/> and FORMAT.md §5).</param>
/// <param name="Severity">Errors make the package invalid; warnings do not.</param>
/// <param name="Message">Human-readable description.</param>
/// <param name="Path">Package-relative file the issue is about, if any.</param>
/// <param name="Line">1-based line number inside <paramref name="Path"/>, if any.</param>
public sealed record ValidationIssue(
    string Code,
    IssueSeverity Severity,
    string Message,
    string? Path = null,
    long? Line = null);

public sealed record ValidationReport
{
    public required string PackageDirectory { get; init; }
    public PackageManifest? Manifest { get; init; }

    /// <summary>
    /// SHA-256 of the exact <c>manifest.json</c> bytes. The manifest lists the SHA-256 of every data file,
    /// so this one value identifies the whole package (<c>ContentPackages.Sha256</c>).
    /// Null when the manifest could not be read.
    /// </summary>
    public string? PackageSha256 { get; init; }

    public required IReadOnlyList<ValidationIssue> Issues { get; init; }

    public bool IsValid => Manifest is not null && !Issues.Any(i => i.Severity == IssueSeverity.Error);
}

/// <summary>Stable rule codes. Never reuse or renumber a code; add new ones.</summary>
public static class IssueCodes
{
    // Package level (all kinds)
    public const string ManifestMissing = "PKG001";
    public const string ManifestInvalid = "PKG002";
    public const string UnsafePath = "PKG003";
    public const string FileMissing = "PKG004";
    public const string SizeMismatch = "PKG005";
    public const string ChecksumMismatch = "PKG006";
    public const string UnlistedFile = "PKG007";
    public const string TextEncoding = "PKG008";
    public const string KindNotSupported = "PKG009";
    public const string RiwayahNotSupported = "PKG010";
    public const string DuplicateEntry = "PKG011";
    public const string KindRulesSkipped = "PKG012";
    public const string TooManyIssues = "PKG999";

    // QuranText
    public const string SurahCount = "QRN001";
    public const string SurahNumbering = "QRN002";
    public const string AyahTotal = "QRN003";
    public const string SurahField = "QRN004";
    public const string RecordMalformed = "QRN005";
    public const string VerseCount = "QRN006";
    public const string VerseIdSequence = "QRN007";
    public const string VerseKeyMismatch = "QRN008";
    public const string FileRoles = "QRN009";
    public const string VerseText = "QRN011";
    public const string Divisions = "QRN012";
    public const string NoticeEmpty = "QRN013";

    // Adhkar
    public const string AdhkarFileRoles = "ADH001";
    public const string AdhkarRecordMalformed = "ADH002";
    public const string AdhkarChapterField = "ADH003";
    public const string AdhkarItemField = "ADH004";
    public const string AdhkarUnknownChapter = "ADH005";
    public const string AdhkarItemPosition = "ADH006";
    public const string AdhkarItemText = "ADH007";
    public const string AdhkarEmptyChapter = "ADH008";
    public const string AdhkarPaddedText = "ADH009";

    // Tafsir
    public const string TafsirFileRoles = "TFS001";
    public const string TafsirRecordMalformed = "TFS002";
    public const string TafsirBookField = "TFS003";
    public const string TafsirRange = "TFS004";
    public const string TafsirOrder = "TFS005";
    public const string TafsirText = "TFS006";
    public const string TafsirCoverage = "TFS007";
}
