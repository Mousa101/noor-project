using System.Globalization;
using System.Text;
using System.Text.Json;

namespace Noor.ContentImport;

/// <summary>
/// Rules for <see cref="ContentKind.Tafsir"/> packages (FORMAT.md §4.3): one book per package. Structure only:
/// the validator never judges the commentary. Entries cover VerseId ranges in order, without overlap; verses a
/// book does not explain are allowed and counted in a warning.
/// </summary>
internal sealed class TafsirValidator : IKindValidator
{
    public const string BookRole = "book";
    public const string EntriesRole = "entries";

    public ContentKind Kind => ContentKind.Tafsir;

    public void Validate(PackageContext package, IssueCollector issues)
    {
        var byRole = package.Manifest.Files.ToDictionary(f => f.Role, StringComparer.Ordinal);
        var unexpected = byRole.Keys.Where(r => r is not BookRole and not EntriesRole).ToList();
        if (!byRole.TryGetValue(BookRole, out var bookFile) || !byRole.TryGetValue(EntriesRole, out var entriesFile) || unexpected.Count > 0)
        {
            var extra = unexpected.Count > 0 ? $" Unexpected roles: {string.Join(", ", unexpected)}." : string.Empty;
            issues.Error(IssueCodes.TafsirFileRoles, $"Tafsir needs exactly the roles \"{BookRole}\" and \"{EntriesRole}\".{extra}", PackageManifest.FileName);
            return;
        }

        CheckBook(package.FullPath(bookFile), bookFile.Path, issues);
        CheckEntries(package.FullPath(entriesFile), entriesFile.Path, issues);
    }

    private static void CheckBook(string fullPath, string path, IssueCollector issues)
    {
        BookRecord? book;
        try
        {
            book = JsonSerializer.Deserialize<BookRecord>(File.ReadAllBytes(fullPath), PackageJson.Options);
        }
        catch (JsonException ex)
        {
            issues.Error(IssueCodes.TafsirRecordMalformed, $"The book file does not match the schema: {ex.Message}", path);
            return;
        }

        if (book is null)
        {
            issues.Error(IssueCodes.TafsirRecordMalformed, "The book file must be an object.", path);
            return;
        }

        foreach (var (value, field) in new[] { (book.NameArabic, "nameArabic"), (book.Author, "author") })
        {
            if (string.IsNullOrWhiteSpace(value) || value.Trim() != value)
            {
                issues.Error(IssueCodes.TafsirBookField, $"{field} is empty or has leading/trailing whitespace.", path);
            }
        }
    }

    private static void CheckEntries(string fullPath, string path, IssueCollector issues)
    {
        var text = File.ReadAllText(fullPath, Encoding.UTF8);
        if (text.Contains('\r', StringComparison.Ordinal))
        {
            issues.Error(IssueCodes.TafsirRecordMalformed, "Lines must end with LF only (no CR).", path);
            return;
        }

        var lines = text.Split('\n');
        var lineCount = lines.Length > 0 && lines[^1].Length == 0 ? lines.Length - 1 : lines.Length;
        var lastTo = 0;
        var covered = 0;

        for (var i = 0; i < lineCount; i++)
        {
            var lineNo = i + 1;
            EntryRecord? entry;
            try
            {
                entry = JsonSerializer.Deserialize<EntryRecord>(lines[i], PackageJson.Options);
            }
            catch (JsonException ex)
            {
                issues.Error(IssueCodes.TafsirRecordMalformed, $"The line is not an entry record: {ex.Message}", path, lineNo);
                continue;
            }

            if (entry is null)
            {
                issues.Error(IssueCodes.TafsirRecordMalformed, "The line is not an entry record.", path, lineNo);
                continue;
            }

            if (entry.FromVerseId < 1 || entry.ToVerseId < entry.FromVerseId || entry.ToVerseId > QuranTextValidator.ExpectedVerses)
            {
                issues.Error(IssueCodes.TafsirRange, $"Range {Count(entry.FromVerseId)}–{Count(entry.ToVerseId)} is not within 1–{QuranTextValidator.ExpectedVerses}.", path, lineNo);
                continue;
            }

            if (entry.FromVerseId <= lastTo)
            {
                issues.Error(IssueCodes.TafsirOrder, $"Range {Count(entry.FromVerseId)}–{Count(entry.ToVerseId)} starts at or before the previous entry's end ({Count(lastTo)}); entries must be in VerseId order without overlap.", path, lineNo);
            }

            lastTo = Math.Max(lastTo, entry.ToVerseId);
            covered += entry.ToVerseId - entry.FromVerseId + 1;

            if (string.IsNullOrWhiteSpace(entry.Text))
            {
                issues.Error(IssueCodes.TafsirText, "text is empty (leave a verse out instead of adding an empty entry).", path, lineNo);
            }
            else if (entry.Text.Any(c => (char.IsControl(c) && c != '\n') || c == '�'))
            {
                issues.Error(IssueCodes.TafsirText, "text contains a control character or U+FFFD.", path, lineNo);
            }
        }

        if (lineCount == 0)
        {
            issues.Error(IssueCodes.TafsirRecordMalformed, "The entries file is empty.", path);
        }
        else if (covered < QuranTextValidator.ExpectedVerses)
        {
            issues.Warning(IssueCodes.TafsirCoverage, $"{Count(QuranTextValidator.ExpectedVerses - covered)} verses have no entry in this book.", path);
        }
    }

    private static string Count(int value) => value.ToString(CultureInfo.InvariantCulture);

    /// <summary><c>book.json</c>: the book as shown to readers. Field names follow <c>tafsir.Sources</c>.</summary>
    internal sealed record BookRecord
    {
        public required string NameArabic { get; init; }
        public required string Author { get; init; }
    }

    /// <summary>One line of <c>entries.jsonl</c>. Field names follow <c>tafsir.Entries</c>.</summary>
    internal sealed record EntryRecord
    {
        public required int FromVerseId { get; init; }
        public required int ToVerseId { get; init; }
        public required string Text { get; init; }
    }
}
