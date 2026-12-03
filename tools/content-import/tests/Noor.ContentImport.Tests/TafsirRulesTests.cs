using Shouldly;

namespace Noor.ContentImport.Tests;

/// <summary>Tafsir rules on SYNTHETIC data: the book name and texts are placeholders, not commentary.</summary>
public sealed class TafsirRulesTests
{
    private const string BookPath = "data/book.json";
    private const string EntriesPath = "data/entries.jsonl";
    private const string DefaultBook = """{"nameArabic": "synthetic book", "author": "synthetic author"}""";

    private static readonly string[] DefaultEntries =
    [
        """{"fromVerseId":1,"toVerseId":1,"text":"synthetic one"}""",
        """{"fromVerseId":2,"toVerseId":4,"text":"synthetic range\nsecond paragraph"}""",
        """{"fromVerseId":5,"toVerseId":6236,"text":"synthetic rest"}""",
    ];

    private static SyntheticPackage Build(string? book = null, string[]? entries = null, (string Role, string Path)[]? roles = null)
    {
        var package = SyntheticPackage.Empty();
        package.WriteData(BookPath, (book ?? DefaultBook) + "\n");
        package.WriteData(EntriesPath, string.Join('\n', entries ?? DefaultEntries) + "\n");
        package.WriteManifest("Tafsir", "null", roles ?? [("book", BookPath), ("entries", EntriesPath)]);
        package.Seal();
        return package;
    }

    private static string[] ErrorCodes(ValidationReport report) =>
        report.Issues.Where(i => i.Severity == IssueSeverity.Error).Select(i => i.Code).Distinct().Order().ToArray();

    [Fact]
    public void A_full_book_is_valid_without_warnings()
    {
        using var package = Build();

        package.Validate().Issues.ShouldBeEmpty();
    }

    [Fact]
    public void Wrong_roles_are_TFS001()
    {
        using var package = Build(roles: [("book", BookPath), ("tafsir", EntriesPath)]);

        ErrorCodes(package.Validate()).ShouldBe([IssueCodes.TafsirFileRoles]);
    }

    [Fact]
    public void Unknown_field_is_TFS002()
    {
        using var package = Build(entries: ["""{"fromVerseId":1,"toVerseId":1,"text":"x","grading":"y"}"""]);

        ErrorCodes(package.Validate()).ShouldBe([IssueCodes.TafsirRecordMalformed]);
    }

    [Fact]
    public void Empty_author_is_TFS003()
    {
        using var package = Build(book: """{"nameArabic": "synthetic", "author": " "}""");

        ErrorCodes(package.Validate()).ShouldBe([IssueCodes.TafsirBookField]);
    }

    [Theory]
    [InlineData(0, 1)]
    [InlineData(5, 4)]
    [InlineData(6236, 6237)]
    public void Bad_range_is_TFS004(int from, int to)
    {
        using var package = Build(entries: [$$"""{"fromVerseId":{{from}},"toVerseId":{{to}},"text":"x"}"""]);

        ErrorCodes(package.Validate()).ShouldBe([IssueCodes.TafsirRange]);
    }

    [Fact]
    public void Overlap_is_TFS005()
    {
        using var package = Build(entries:
        [
            """{"fromVerseId":1,"toVerseId":3,"text":"x"}""",
            """{"fromVerseId":3,"toVerseId":6236,"text":"y"}""",
        ]);

        ErrorCodes(package.Validate()).ShouldBe([IssueCodes.TafsirOrder]);
    }

    [Theory]
    [InlineData("\"\"")]
    [InlineData("\"bad \\u0007\"")]
    public void Invalid_text_is_TFS006(string text)
    {
        using var package = Build(entries: [$$"""{"fromVerseId":1,"toVerseId":6236,"text":{{text}}}"""]);

        ErrorCodes(package.Validate()).ShouldBe([IssueCodes.TafsirText]);
    }

    [Fact]
    public void Gaps_are_allowed_with_a_TFS007_warning()
    {
        using var package = Build(entries: ["""{"fromVerseId":10,"toVerseId":20,"text":"x"}"""]);

        var report = package.Validate();

        report.IsValid.ShouldBeTrue();
        report.Issues.Select(i => i.Code).ShouldBe([IssueCodes.TafsirCoverage]);
    }
}
