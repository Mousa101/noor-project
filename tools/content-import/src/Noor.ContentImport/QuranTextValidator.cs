using System.Globalization;
using System.Text;
using System.Text.Json;

namespace Noor.ContentImport;

/// <summary>
/// Rules for <see cref="ContentKind.QuranText"/> packages (FORMAT.md §4.1).
/// The validator checks structure and internal consistency only. It holds no Quranic data of its own:
/// the per-surah ayah counts come from the package's surah table, checked against the frozen totals.
/// </summary>
internal sealed class QuranTextValidator : IKindValidator
{
    public const int ExpectedSurahs = 114;
    public const int ExpectedVerses = 6236;
    public const string SurahsRole = "surahs";
    public const string VersesRole = "verses";
    public const string DivisionsRole = "divisions";
    public const string NoticeRole = "notice";

    // Frozen totals of the Madani Mushaf (Hafs) divisions.
    public const int ExpectedJuz = 30;
    public const int ExpectedHizbQuarters = 240;
    public const int ExpectedPages = 604;

    public ContentKind Kind => ContentKind.QuranText;

    public void Validate(PackageContext package, IssueCollector issues)
    {
        if (package.Manifest.Riwayah != PackageValidator.SupportedRiwayah)
        {
            issues.Error(IssueCodes.RiwayahNotSupported, $"QuranText packages must declare riwayah \"{PackageValidator.SupportedRiwayah}\".", PackageManifest.FileName);
            return;
        }

        var byRole = package.Manifest.Files.ToDictionary(f => f.Role, StringComparer.Ordinal);
        var unexpected = byRole.Keys.Where(r => r is not SurahsRole and not VersesRole and not DivisionsRole and not NoticeRole).ToList();
        if (!byRole.TryGetValue(SurahsRole, out var surahsFile) || !byRole.TryGetValue(VersesRole, out var versesFile) || unexpected.Count > 0)
        {
            var extra = unexpected.Count > 0 ? $" Unexpected roles: {string.Join(", ", unexpected)}." : string.Empty;
            issues.Error(IssueCodes.FileRoles, $"QuranText needs the roles \"{SurahsRole}\" and \"{VersesRole}\" (optional: \"{DivisionsRole}\", \"{NoticeRole}\").{extra}", PackageManifest.FileName);
            return;
        }

        var expectedKeys = CheckSurahs(package.FullPath(surahsFile), surahsFile.Path, issues);
        CheckVerses(package.FullPath(versesFile), versesFile.Path, expectedKeys, issues);

        if (byRole.TryGetValue(DivisionsRole, out var divisionsFile))
        {
            CheckDivisions(package.FullPath(divisionsFile), divisionsFile.Path, issues);
        }

        if (byRole.TryGetValue(NoticeRole, out var noticeFile) && string.IsNullOrWhiteSpace(File.ReadAllText(package.FullPath(noticeFile), Encoding.UTF8)))
        {
            issues.Error(IssueCodes.NoticeEmpty, "The notice file (the source's copyright/licence text) is empty.", noticeFile.Path);
        }
    }

    /// <summary>
    /// Juz, hizb-quarter and page starts as VerseIds (strictly increasing, starting at verse 1), and the sajda verses.
    /// Only the frozen counts and the ordering are checked; the boundaries themselves come from the source.
    /// </summary>
    private static void CheckDivisions(string fullPath, string path, IssueCollector issues)
    {
        DivisionsRecord? d;
        try
        {
            d = JsonSerializer.Deserialize<DivisionsRecord>(File.ReadAllBytes(fullPath), PackageJson.Options);
        }
        catch (JsonException ex)
        {
            issues.Error(IssueCodes.Divisions, $"The divisions file does not match the schema: {ex.Message}", path);
            return;
        }

        if (d is null)
        {
            issues.Error(IssueCodes.Divisions, "The divisions file must be an object.", path);
            return;
        }

        CheckStarts(d.Juz, "juz", ExpectedJuz, path, issues);
        CheckStarts(d.HizbQuarters, "hizbQuarters", ExpectedHizbQuarters, path, issues);
        CheckStarts(d.Pages, "pages", ExpectedPages, path, issues);

        var last = 0;
        foreach (var s in d.Sajdas)
        {
            if (s is null || s.VerseId <= last || s.VerseId > ExpectedVerses)
            {
                issues.Error(IssueCodes.Divisions, "sajdas must list VerseIds in increasing order within 1–6236.", path);
                return;
            }

            last = s.VerseId;
        }

        if (d.Sajdas.Count == 0)
        {
            issues.Error(IssueCodes.Divisions, "sajdas is empty.", path);
        }
    }

    private static void CheckStarts(List<int> starts, string field, int expected, string path, IssueCollector issues)
    {
        if (starts.Count != expected)
        {
            issues.Error(IssueCodes.Divisions, $"{field} has {Count(starts.Count)} entries; expected {Count(expected)}.", path);
            return;
        }

        if (starts[0] != 1)
        {
            issues.Error(IssueCodes.Divisions, $"{field} must start at VerseId 1.", path);
        }

        for (var i = 1; i < starts.Count; i++)
        {
            if (starts[i] <= starts[i - 1] || starts[i] > ExpectedVerses)
            {
                issues.Error(IssueCodes.Divisions, $"{field}[{Count(i)}] = {Count(starts[i])} is not increasing within 1–{ExpectedVerses}.", path);
                return;
            }
        }
    }

    /// <summary>Returns the expected (surah, ayah) for each VerseId, or null if the surah table is unusable.</summary>
    private static (int Surah, int Ayah)[]? CheckSurahs(string fullPath, string path, IssueCollector issues)
    {
        List<SurahRecord>? surahs;
        try
        {
            surahs = JsonSerializer.Deserialize<List<SurahRecord>>(File.ReadAllBytes(fullPath), PackageJson.Options);
        }
        catch (JsonException ex)
        {
            issues.Error(IssueCodes.RecordMalformed, $"The surah table does not match the schema: {ex.Message}", path);
            return null;
        }

        if (surahs is null || surahs.Any(s => s is null))
        {
            issues.Error(IssueCodes.RecordMalformed, "The surah table must be an array of surah objects.", path);
            return null;
        }

        var usable = true;
        if (surahs.Count != ExpectedSurahs)
        {
            issues.Error(IssueCodes.SurahCount, $"Found {Count(surahs.Count)} surahs; expected {ExpectedSurahs}.", path);
            usable = false;
        }

        var revelationOrders = new HashSet<int>();
        for (var i = 0; i < surahs.Count; i++)
        {
            var s = surahs[i];
            if (s.Number != i + 1)
            {
                issues.Error(IssueCodes.SurahNumbering, $"Entry {Count(i + 1)} has number {Count(s.Number)}; surahs must be numbered 1–{ExpectedSurahs} in order.", path);
                usable = false;
            }

            if (s.AyahCount < 1)
            {
                issues.Error(IssueCodes.AyahTotal, $"Surah {Count(s.Number)} has ayahCount {Count(s.AyahCount)}.", path);
                usable = false;
            }

            if (string.IsNullOrWhiteSpace(s.NameArabic) || s.NameArabic.Trim() != s.NameArabic)
            {
                issues.Error(IssueCodes.SurahField, $"Surah {Count(s.Number)}: nameArabic is empty or has leading/trailing whitespace.", path);
            }

            if (s.RevelationOrder is { } order && (order < 1 || order > ExpectedSurahs || !revelationOrders.Add(order)))
            {
                issues.Error(IssueCodes.SurahField, $"Surah {Count(s.Number)}: revelationOrder {Count(order)} is out of range or repeated.", path);
            }
        }

        var total = surahs.Sum(s => Math.Max(s.AyahCount, 0));
        if (total != ExpectedVerses)
        {
            issues.Error(IssueCodes.AyahTotal, $"The ayah counts add up to {Count(total)}; expected {ExpectedVerses}.", path);
            usable = false;
        }

        if (!usable)
        {
            return null;
        }

        var keys = new (int, int)[ExpectedVerses];
        var index = 0;
        foreach (var s in surahs)
        {
            for (var ayah = 1; ayah <= s.AyahCount; ayah++)
            {
                keys[index++] = (s.Number, ayah);
            }
        }

        return keys;
    }

    private static void CheckVerses(string fullPath, string path, (int Surah, int Ayah)[]? expectedKeys, IssueCollector issues)
    {
        var text = File.ReadAllText(fullPath, Encoding.UTF8);
        if (text.Contains('\r', StringComparison.Ordinal))
        {
            issues.Error(IssueCodes.RecordMalformed, "Lines must end with LF only (no CR).", path);
            return;
        }

        var lines = text.Split('\n');
        var lineCount = lines.Length > 0 && lines[^1].Length == 0 ? lines.Length - 1 : lines.Length;

        for (var i = 0; i < lineCount; i++)
        {
            var lineNo = i + 1;
            VerseRecord? verse;
            try
            {
                verse = JsonSerializer.Deserialize<VerseRecord>(lines[i], PackageJson.Options);
            }
            catch (JsonException ex)
            {
                issues.Error(IssueCodes.RecordMalformed, $"The line is not a verse record: {ex.Message}", path, lineNo);
                continue;
            }

            if (verse is null)
            {
                issues.Error(IssueCodes.RecordMalformed, "The line is not a verse record.", path, lineNo);
                continue;
            }

            if (verse.VerseId != lineNo)
            {
                issues.Error(IssueCodes.VerseIdSequence, $"verseId is {Count(verse.VerseId)}; expected {Count(lineNo)} (verses are listed in VerseId order, 1–{ExpectedVerses}).", path, lineNo);
            }

            if (expectedKeys is not null && i < expectedKeys.Length && (verse.Surah, verse.Ayah) != expectedKeys[i])
            {
                var (s, a) = expectedKeys[i];
                issues.Error(IssueCodes.VerseKeyMismatch, $"Verse key is {Count(verse.Surah)}:{Count(verse.Ayah)}; the surah table puts {Count(s)}:{Count(a)} here.", path, lineNo);
            }

            CheckText(verse.TextUthmani, "textUthmani", required: true, path, lineNo, issues);
            CheckText(verse.TextImlaei, "textImlaei", required: false, path, lineNo, issues);
        }

        if (lineCount != ExpectedVerses)
        {
            issues.Error(IssueCodes.VerseCount, $"Found {Count(lineCount)} verse lines; expected {ExpectedVerses}.", path);
        }
    }

    /// <summary>
    /// Text is never normalised (DATABASE_DESIGN §1). It is only rejected when it is empty, padded,
    /// or contains control characters or U+FFFD (a sign of a broken conversion upstream).
    /// </summary>
    private static void CheckText(string? value, string field, bool required, string path, long lineNo, IssueCollector issues)
    {
        if (value is null)
        {
            if (required)
            {
                issues.Error(IssueCodes.VerseText, $"{field} is missing.", path, lineNo);
            }

            return;
        }

        if (string.IsNullOrWhiteSpace(value))
        {
            issues.Error(IssueCodes.VerseText, $"{field} is empty.", path, lineNo);
        }
        else if (char.IsWhiteSpace(value[0]) || char.IsWhiteSpace(value[^1]))
        {
            issues.Error(IssueCodes.VerseText, $"{field} has leading or trailing whitespace.", path, lineNo);
        }
        else if (value.Any(c => char.IsControl(c) || c == '�'))
        {
            issues.Error(IssueCodes.VerseText, $"{field} contains a control character or U+FFFD.", path, lineNo);
        }
    }

    private static string Count(int value) => value.ToString(CultureInfo.InvariantCulture);

    internal enum RevelationType
    {
        Makki,
        Madani,
    }

    /// <summary>One entry of <c>surahs.json</c>. Field names follow <c>quran.Surahs</c>.</summary>
    internal sealed record SurahRecord
    {
        public required int Number { get; init; }
        public required string NameArabic { get; init; }
        public string? NameTransliterated { get; init; }
        public string? NameEnglish { get; init; }
        public required RevelationType RevelationType { get; init; }
        public int? RevelationOrder { get; init; }
        public required int AyahCount { get; init; }
    }

    internal enum SajdaType
    {
        Recommended,
        Obligatory,
    }

    internal sealed record SajdaRecord
    {
        public required int VerseId { get; init; }
        public required SajdaType Type { get; init; }
    }

    /// <summary><c>divisions.json</c>: start VerseIds of each juz, hizb quarter and Mushaf page, and the sajda verses.</summary>
    internal sealed record DivisionsRecord
    {
        public required List<int> Juz { get; init; }
        public required List<int> HizbQuarters { get; init; }
        public required List<int> Pages { get; init; }
        public required List<SajdaRecord> Sajdas { get; init; }
    }

    /// <summary>One line of <c>verses.jsonl</c>. Field names follow <c>quran.Verses</c>.</summary>
    internal sealed record VerseRecord
    {
        public required int VerseId { get; init; }
        public required int Surah { get; init; }
        public required int Ayah { get; init; }
        public required string TextUthmani { get; init; }
        public string? TextImlaei { get; init; }
    }
}
