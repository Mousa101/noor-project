using Shouldly;

namespace Noor.ContentImport.Tests;

/// <summary>QuranText rules on synthetic data (see <see cref="SyntheticPackage"/>).</summary>
public sealed class QuranTextRulesTests
{
    private static string[] ErrorCodes(ValidationReport report) =>
        report.Issues.Where(i => i.Severity == IssueSeverity.Error).Select(i => i.Code).Distinct().Order().ToArray();

    [Fact]
    public void Wrong_file_roles_are_QRN009()
    {
        using var package = SyntheticPackage.QuranText(seal: false);
        package.WriteManifest("QuranText", "\"Hafs\"", [("surahs", SyntheticPackage.SurahsPath), ("ayat", SyntheticPackage.VersesPath)]);
        package.Seal();

        ErrorCodes(package.Validate()).ShouldBe([IssueCodes.FileRoles]);
    }

    [Fact]
    public void Missing_surah_is_QRN001_and_breaks_the_total()
    {
        // Drop the last surah row: 113 surahs, and the ayah counts no longer reach 6236.
        using var package = SyntheticPackage.QuranText(seal: false);
        var surahs = File.ReadAllLines(Path.Combine(package.Root, "data", "surahs.json")).ToList();
        surahs.RemoveAt(surahs.Count - 2); // the last surah object
        surahs[^2] = surahs[^2].TrimEnd(',');
        package.WriteData(SyntheticPackage.SurahsPath, string.Join('\n', surahs) + "\n");
        package.Seal();

        var codes = ErrorCodes(package.Validate());

        codes.ShouldContain(IssueCodes.SurahCount);
        codes.ShouldContain(IssueCodes.AyahTotal);
        codes.ShouldNotContain(IssueCodes.VerseKeyMismatch); // no key walk on an unusable table
    }

    [Fact]
    public void Out_of_order_surah_numbers_are_QRN002()
    {
        using var package = SyntheticPackage.QuranText(surahLine: s => SyntheticPackage.DefaultSurah(
            s switch { 2 => 3, 3 => 2, _ => s }, SyntheticPackage.SyntheticAyahCount(s)));

        ErrorCodes(package.Validate()).ShouldBe([IssueCodes.SurahNumbering]);
    }

    [Fact]
    public void Ayah_total_other_than_6236_is_QRN003()
    {
        using var package = SyntheticPackage.QuranText(surahLine: s => SyntheticPackage.DefaultSurah(
            s, SyntheticPackage.SyntheticAyahCount(s) + (s == 1 ? 1 : 0)));

        ErrorCodes(package.Validate()).ShouldBe([IssueCodes.AyahTotal]);
    }

    [Fact]
    public void Zero_ayah_count_is_QRN003()
    {
        using var package = SyntheticPackage.QuranText(surahLine: s => SyntheticPackage.DefaultSurah(s, s == 5 ? 0 : SyntheticPackage.SyntheticAyahCount(s)));

        ErrorCodes(package.Validate()).ShouldBe([IssueCodes.AyahTotal]);
    }

    [Theory]
    [InlineData("\"nameArabic\": \"\"")]
    [InlineData("\"nameArabic\": \" padded \"")]
    public void Bad_surah_name_is_QRN004(string name)
    {
        using var package = SyntheticPackage.QuranText(surahLine: s =>
            SyntheticPackage.DefaultSurah(s, SyntheticPackage.SyntheticAyahCount(s))
                .Replace($"\"nameArabic\": \"synthetic-{s}\"", s == 7 ? name : $"\"nameArabic\": \"synthetic-{s}\"", StringComparison.Ordinal));

        ErrorCodes(package.Validate()).ShouldBe([IssueCodes.SurahField]);
    }

    [Theory]
    [InlineData("\"revelationType\": \"Makki\"", "\"revelationType\": \"Unknown\"")]
    [InlineData("\"ayahCount\"", "\"ayahcount\"")]
    [InlineData("\"number\": 9,", "\"number\": \"9\",")]
    public void Malformed_surah_table_is_QRN005(string find, string replace)
    {
        using var package = SyntheticPackage.QuranText(surahLine: s =>
            s == 9 ? SyntheticPackage.DefaultSurah(s, SyntheticPackage.SyntheticAyahCount(s)).Replace(find, replace, StringComparison.Ordinal)
                   : SyntheticPackage.DefaultSurah(s, SyntheticPackage.SyntheticAyahCount(s)));

        ErrorCodes(package.Validate()).ShouldBe([IssueCodes.RecordMalformed]);
    }

    [Theory]
    [InlineData("not json")]
    [InlineData("")]
    [InlineData("""{"verseId":100,"surah":2,"ayah":45}""")]
    [InlineData("""{"verseId":100,"surah":2,"ayah":45,"textUthmani":"x","juz":1}""")]
    public void Malformed_verse_line_is_QRN005_with_line_number(string badLine)
    {
        using var package = SyntheticPackage.QuranText(verseLine: (id, s, a) => id == 100 ? badLine : SyntheticPackage.DefaultVerse(id, s, a));

        var report = package.Validate();

        ErrorCodes(report).ShouldBe([IssueCodes.RecordMalformed]);
        report.Issues.ShouldContain(i => i.Code == IssueCodes.RecordMalformed && i.Line == 100);
    }

    [Fact]
    public void Crlf_line_endings_are_QRN005()
    {
        using var package = SyntheticPackage.QuranText(verseLine: (id, s, a) => SyntheticPackage.DefaultVerse(id, s, a) + "\r");

        var report = package.Validate();

        ErrorCodes(report).ShouldBe([IssueCodes.RecordMalformed]);
        report.Issues.Count(i => i.Code == IssueCodes.RecordMalformed).ShouldBe(1);
    }

    [Fact]
    public void Missing_verse_is_QRN006_and_shifts_ids()
    {
        using var package = SyntheticPackage.QuranText(verseLine: (id, s, a) => id == 6236 ? null : SyntheticPackage.DefaultVerse(id, s, a));

        ErrorCodes(package.Validate()).ShouldBe([IssueCodes.VerseCount]);
    }

    [Fact]
    public void Extra_verse_is_QRN006()
    {
        using var package = SyntheticPackage.QuranText(verseLine: (id, s, a) =>
            id == 6236 ? SyntheticPackage.DefaultVerse(id, s, a) + "\n" + SyntheticPackage.DefaultVerse(6237, 114, 55) : SyntheticPackage.DefaultVerse(id, s, a));

        ErrorCodes(package.Validate()).ShouldBe([IssueCodes.VerseCount]);
    }

    [Fact]
    public void Verse_id_gap_is_QRN007()
    {
        using var package = SyntheticPackage.QuranText(verseLine: (id, s, a) => SyntheticPackage.DefaultVerse(id == 500 ? 501 : id, s, a));

        var report = package.Validate();

        ErrorCodes(report).ShouldBe([IssueCodes.VerseIdSequence]);
        report.Issues.ShouldContain(i => i.Line == 500);
    }

    [Fact]
    public void Verse_key_that_disagrees_with_the_surah_table_is_QRN008()
    {
        // Verse 56 is the first ayah of synthetic surah 2; claim it is 1:56 instead.
        using var package = SyntheticPackage.QuranText(verseLine: (id, s, a) => id == 56 ? SyntheticPackage.DefaultVerse(56, 1, 56) : SyntheticPackage.DefaultVerse(id, s, a));

        var report = package.Validate();

        ErrorCodes(report).ShouldBe([IssueCodes.VerseKeyMismatch]);
        report.Issues.ShouldContain(i => i.Line == 56);
    }

    [Theory]
    [InlineData("\"\"")]
    [InlineData("\"   \"")]
    [InlineData("\" leading\"")]
    [InlineData("\"trailing \"")]
    [InlineData("\"tab\\u0009inside\"")]
    [InlineData("\"broken\\uFFFDconversion\"")]
    public void Bad_verse_text_is_QRN011(string text)
    {
        using var package = SyntheticPackage.QuranText(verseLine: (id, s, a) =>
            id == 42 ? $"{{\"verseId\":42,\"surah\":{s},\"ayah\":{a},\"textUthmani\":{text}}}" : SyntheticPackage.DefaultVerse(id, s, a));

        var report = package.Validate();

        ErrorCodes(report).ShouldBe([IssueCodes.VerseText]);
        report.Issues.ShouldContain(i => i.Line == 42);
    }

    [Fact]
    public void Text_with_combining_marks_and_format_characters_is_accepted_unchanged()
    {
        // Arbitrary combining marks (U+064E, U+0670) and a zero-width joiner, not Quranic text:
        // the validator must not reject or normalise them.
        const string text = "\\u0628\\u064E\\u0670\\u200D\\u0628";
        using var package = SyntheticPackage.QuranText(verseLine: (id, s, a) =>
            $"{{\"verseId\":{id},\"surah\":{s},\"ayah\":{a},\"textUthmani\":\"{text}\",\"textImlaei\":\"\\u0628\\u0628\"}}");

        package.Validate().IsValid.ShouldBeTrue();
    }

    // Synthetic divisions: increasing placeholder starts with the frozen counts, not real juz/page boundaries.
    private static string Starts(int count, int step) => "[" + string.Join(",", Enumerable.Range(0, count).Select(i => 1 + (i * step))) + "]";

    private static SyntheticPackage WithExtras(string? divisions, string notice = "Synthetic notice\n")
    {
        var package = SyntheticPackage.QuranText(seal: false);
        package.WriteData("data/divisions.json", divisions ?? $$"""{"juz":{{Starts(30, 200)}},"hizbQuarters":{{Starts(240, 25)}},"pages":{{Starts(604, 10)}},"sajdas":[{"verseId":100,"type":"Recommended"},{"verseId":200,"type":"Obligatory"}]}""" + "\n");
        package.WriteData("data/NOTICE.txt", notice);
        package.WriteManifest("QuranText", "\"Hafs\"",
        [
            ("surahs", SyntheticPackage.SurahsPath),
            ("verses", SyntheticPackage.VersesPath),
            ("divisions", "data/divisions.json"),
            ("notice", "data/NOTICE.txt"),
        ]);
        package.Seal();
        return package;
    }

    [Fact]
    public void Divisions_and_notice_roles_are_accepted()
    {
        using var package = WithExtras(null);

        package.Validate().Issues.ShouldBeEmpty();
    }

    [Theory]
    [InlineData("""{"juz":[1,2],"hizbQuarters":[1],"pages":[1],"sajdas":[]}""")]
    [InlineData("""{"juz":[2],"hizbQuarters":[1],"pages":[1],"sajdas":[{"verseId":1,"type":"Recommended"}]}""")]
    [InlineData("""{"juz":[],"hizbQuarters":[],"pages":[],"sajdas":[{"verseId":1,"type":"Sometimes"}]}""")]
    public void Bad_divisions_are_QRN012(string divisions)
    {
        using var package = WithExtras(divisions + "\n");

        ErrorCodes(package.Validate()).ShouldBe([IssueCodes.Divisions]);
    }

    [Fact]
    public void Empty_notice_is_QRN013()
    {
        using var package = WithExtras(null, notice: "  \n");

        ErrorCodes(package.Validate()).ShouldBe([IssueCodes.NoticeEmpty]);
    }
}
