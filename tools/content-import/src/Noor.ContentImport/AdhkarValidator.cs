using System.Globalization;
using System.Text;
using System.Text.Json;

namespace Noor.ContentImport;

/// <summary>
/// Rules for <see cref="ContentKind.Adhkar"/> packages (FORMAT.md §4.2).
/// Structure and internal consistency only: the validator holds no adhkar text of its own and never
/// judges wording, grading or sources. Correctness comes from the source (D-16), the two-person
/// approval and the scholarly review (R-01).
/// </summary>
internal sealed class AdhkarValidator : IKindValidator
{
    public const string ChaptersRole = "chapters";
    public const string ItemsRole = "items";

    public ContentKind Kind => ContentKind.Adhkar;

    public void Validate(PackageContext package, IssueCollector issues)
    {
        var byRole = package.Manifest.Files.ToDictionary(f => f.Role, StringComparer.Ordinal);
        var unexpected = byRole.Keys.Where(r => r is not ChaptersRole and not ItemsRole).ToList();
        if (!byRole.TryGetValue(ChaptersRole, out var chaptersFile) || !byRole.TryGetValue(ItemsRole, out var itemsFile) || unexpected.Count > 0)
        {
            var extra = unexpected.Count > 0 ? $" Unexpected roles: {string.Join(", ", unexpected)}." : string.Empty;
            issues.Error(IssueCodes.AdhkarFileRoles, $"Adhkar needs exactly the roles \"{ChaptersRole}\" and \"{ItemsRole}\".{extra}", PackageManifest.FileName);
            return;
        }

        var chapterIds = CheckChapters(package.FullPath(chaptersFile), chaptersFile.Path, issues);
        CheckItems(package.FullPath(itemsFile), itemsFile.Path, chapterIds, issues);
    }

    /// <summary>Returns the chapter ids in order, or null when the table is unusable.</summary>
    private static List<int>? CheckChapters(string fullPath, string path, IssueCollector issues)
    {
        List<ChapterRecord>? chapters;
        try
        {
            chapters = JsonSerializer.Deserialize<List<ChapterRecord>>(File.ReadAllBytes(fullPath), PackageJson.Options);
        }
        catch (JsonException ex)
        {
            issues.Error(IssueCodes.AdhkarRecordMalformed, $"The chapter table does not match the schema: {ex.Message}", path);
            return null;
        }

        if (chapters is null || chapters.Count == 0 || chapters.Any(c => c is null))
        {
            issues.Error(IssueCodes.AdhkarRecordMalformed, "The chapter table must be a non-empty array of chapter objects.", path);
            return null;
        }

        var ids = new HashSet<int>();
        for (var i = 0; i < chapters.Count; i++)
        {
            var c = chapters[i];
            if (c.Id < 1 || !ids.Add(c.Id))
            {
                issues.Error(IssueCodes.AdhkarChapterField, $"Entry {Count(i + 1)}: id {Count(c.Id)} is not a unique positive integer.", path);
            }

            if (c.SortOrder != i + 1)
            {
                issues.Error(IssueCodes.AdhkarChapterField, $"Chapter {Count(c.Id)}: sortOrder is {Count(c.SortOrder)}; expected {Count(i + 1)} (chapters are listed in display order).", path);
            }

            CheckText(c.Title, $"Chapter {Count(c.Id)}: title", path, null, IssueCodes.AdhkarChapterField, issues);
            CheckUrl(c.AudioUrl, $"Chapter {Count(c.Id)}: audioUrl", path, null, IssueCodes.AdhkarChapterField, issues);
        }

        return chapters.Select(c => c.Id).ToList();
    }

    private static void CheckItems(string fullPath, string path, List<int>? chapterIds, IssueCollector issues)
    {
        var text = File.ReadAllText(fullPath, Encoding.UTF8);
        if (text.Contains('\r', StringComparison.Ordinal))
        {
            issues.Error(IssueCodes.AdhkarRecordMalformed, "Lines must end with LF only (no CR).", path);
            return;
        }

        var lines = text.Split('\n');
        var lineCount = lines.Length > 0 && lines[^1].Length == 0 ? lines.Length - 1 : lines.Length;
        var known = chapterIds is null ? null : new HashSet<int>(chapterIds);
        var ids = new HashSet<int>();
        var lastPosition = new Dictionary<int, int>();
        var unreadable = false;

        for (var i = 0; i < lineCount; i++)
        {
            var lineNo = i + 1;
            ItemRecord? item;
            try
            {
                item = JsonSerializer.Deserialize<ItemRecord>(lines[i], PackageJson.Options);
            }
            catch (JsonException ex)
            {
                issues.Error(IssueCodes.AdhkarRecordMalformed, $"The line is not an item record: {ex.Message}", path, lineNo);
                unreadable = true;
                continue;
            }

            if (item is null)
            {
                issues.Error(IssueCodes.AdhkarRecordMalformed, "The line is not an item record.", path, lineNo);
                unreadable = true;
                continue;
            }

            if (item.Id < 1 || !ids.Add(item.Id))
            {
                issues.Error(IssueCodes.AdhkarItemField, $"id {Count(item.Id)} is not a unique positive integer.", path, lineNo);
            }

            if (item.Repeat < 1)
            {
                issues.Error(IssueCodes.AdhkarItemField, $"Item {Count(item.Id)}: repeat is {Count(item.Repeat)}; it must be at least 1.", path, lineNo);
            }

            if (known is not null && !known.Contains(item.ChapterId))
            {
                issues.Error(IssueCodes.AdhkarUnknownChapter, $"Item {Count(item.Id)}: chapterId {Count(item.ChapterId)} is not in the chapter table.", path, lineNo);
            }
            else
            {
                var expected = lastPosition.GetValueOrDefault(item.ChapterId) + 1;
                if (item.Position != expected)
                {
                    issues.Error(IssueCodes.AdhkarItemPosition, $"Item {Count(item.Id)}: position is {Count(item.Position)}; expected {Count(expected)} (positions run 1, 2, 3… within each chapter).", path, lineNo);
                }

                lastPosition[item.ChapterId] = Math.Max(item.Position, expected);
            }

            CheckText(item.Text, $"Item {Count(item.Id)}: text", path, lineNo, IssueCodes.AdhkarItemText, issues);
            CheckUrl(item.AudioUrl, $"Item {Count(item.Id)}: audioUrl", path, lineNo, IssueCodes.AdhkarItemField, issues);
        }

        if (lineCount == 0)
        {
            issues.Error(IssueCodes.AdhkarRecordMalformed, "The items file is empty.", path);
        }

        // An unreadable line may belong to any chapter, so empty chapters are only reported when every line was read.
        if (chapterIds is not null && !unreadable)
        {
            foreach (var id in chapterIds.Where(id => !lastPosition.ContainsKey(id)))
            {
                issues.Error(IssueCodes.AdhkarEmptyChapter, $"Chapter {Count(id)} has no items.", path);
            }
        }
    }

    /// <summary>
    /// Text is never normalised (DATABASE_DESIGN §1). Empty text, control characters other than a line
    /// break, and U+FFFD are errors. Leading/trailing whitespace is kept as the source has it and only
    /// reported as a warning; the app trims it for display.
    /// </summary>
    private static void CheckText(string? value, string field, string path, long? lineNo, string code, IssueCollector issues)
    {
        if (string.IsNullOrWhiteSpace(value))
        {
            issues.Error(code, $"{field} is empty.", path, lineNo);
            return;
        }

        if (value.Any(c => (char.IsControl(c) && c != '\n') || c == '�'))
        {
            issues.Error(code, $"{field} contains a control character or U+FFFD.", path, lineNo);
        }
        else if (char.IsWhiteSpace(value[0]) || char.IsWhiteSpace(value[^1]))
        {
            issues.Warning(IssueCodes.AdhkarPaddedText, $"{field} has leading or trailing whitespace (kept as the source has it).", path, lineNo);
        }
    }

    private static void CheckUrl(string? value, string field, string path, long? lineNo, string code, IssueCollector issues)
    {
        if (value is null)
        {
            return;
        }

        if (!Uri.TryCreate(value, UriKind.Absolute, out var uri) || (uri.Scheme != Uri.UriSchemeHttps && uri.Scheme != Uri.UriSchemeHttp))
        {
            issues.Error(code, $"{field} is not an absolute http(s) URL.", path, lineNo);
        }
    }

    private static string Count(int value) => value.ToString(CultureInfo.InvariantCulture);

    /// <summary>One entry of <c>chapters.json</c>. Field names follow <c>adhkar.Categories</c>.</summary>
    internal sealed record ChapterRecord
    {
        public required int Id { get; init; }
        public required string Title { get; init; }
        public required int SortOrder { get; init; }
        public string? AudioUrl { get; init; }
    }

    /// <summary>One line of <c>items.jsonl</c>. Field names follow <c>adhkar.Items</c>.</summary>
    internal sealed record ItemRecord
    {
        public required int Id { get; init; }
        public required int ChapterId { get; init; }
        public required int Position { get; init; }
        public required string Text { get; init; }
        public required int Repeat { get; init; }
        public string? AudioUrl { get; init; }
    }
}
