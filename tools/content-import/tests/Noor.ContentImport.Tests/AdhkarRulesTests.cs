using Shouldly;

namespace Noor.ContentImport.Tests;

/// <summary>
/// Adhkar rules on SYNTHETIC data. The chapter titles and item texts are placeholders, not adhkar:
/// never copy them into a real package.
/// </summary>
public sealed class AdhkarRulesTests
{
    private const string ChaptersPath = "data/chapters.json";
    private const string ItemsPath = "data/items.jsonl";

    private static readonly string[] DefaultChapters =
    [
        """{"id": 27, "title": "synthetic chapter A", "sortOrder": 1, "audioUrl": "http://example.invalid/a.mp3"}""",
        """{"id": 1, "title": "synthetic chapter B", "sortOrder": 2}""",
    ];

    private static readonly string[] DefaultItems =
    [
        """{"id":75,"chapterId":27,"position":1,"text":"synthetic placeholder one","repeat":1,"audioUrl":"http://example.invalid/75.mp3"}""",
        """{"id":76,"chapterId":27,"position":2,"text":"synthetic placeholder two\nsecond line","repeat":3}""",
        """{"id":1,"chapterId":1,"position":1,"text":"synthetic placeholder three","repeat":100}""",
    ];

    private static SyntheticPackage Build(string[]? chapters = null, string[]? items = null, (string Role, string Path)[]? roles = null)
    {
        var package = SyntheticPackage.Empty();
        package.WriteData(ChaptersPath, "[\n  " + string.Join(",\n  ", chapters ?? DefaultChapters) + "\n]\n");
        package.WriteData(ItemsPath, string.Join('\n', items ?? DefaultItems) + "\n");
        package.WriteManifest("Adhkar", "null", roles ?? [("chapters", ChaptersPath), ("items", ItemsPath)]);
        package.Seal();
        return package;
    }

    private static string[] ErrorCodes(ValidationReport report) =>
        report.Issues.Where(i => i.Severity == IssueSeverity.Error).Select(i => i.Code).Distinct().Order().ToArray();

    [Fact]
    public void A_well_formed_package_is_valid()
    {
        using var package = Build();

        var report = package.Validate();

        report.Issues.ShouldBeEmpty();
        report.IsValid.ShouldBeTrue();
    }

    [Fact]
    public void Wrong_roles_are_ADH001()
    {
        using var package = Build(roles: [("chapters", ChaptersPath), ("adhkar", ItemsPath)]);

        ErrorCodes(package.Validate()).ShouldBe([IssueCodes.AdhkarFileRoles]);
    }

    [Fact]
    public void Unknown_property_is_ADH002()
    {
        using var package = Build(items: [.. DefaultItems[..2], """{"id":1,"chapterId":1,"position":1,"text":"x","repeat":1,"grading":"Sahih"}"""]);

        ErrorCodes(package.Validate()).ShouldBe([IssueCodes.AdhkarRecordMalformed]);
    }

    [Fact]
    public void Duplicate_chapter_id_and_bad_sort_order_are_ADH003()
    {
        using var package = Build(chapters:
        [
            DefaultChapters[0],
            """{"id": 27, "title": "synthetic chapter B", "sortOrder": 5}""",
        ]);

        ErrorCodes(package.Validate()).ShouldContain(IssueCodes.AdhkarChapterField);
    }

    [Fact]
    public void Duplicate_item_id_and_zero_repeat_are_ADH004()
    {
        using var package = Build(items:
        [
            DefaultItems[0],
            """{"id":75,"chapterId":27,"position":2,"text":"synthetic","repeat":0}""",
            DefaultItems[2],
        ]);

        ErrorCodes(package.Validate()).ShouldBe([IssueCodes.AdhkarItemField]);
    }

    [Fact]
    public void Item_in_an_unknown_chapter_is_ADH005()
    {
        using var package = Build(items: [.. DefaultItems, """{"id":9,"chapterId":999,"position":1,"text":"synthetic","repeat":1}"""]);

        ErrorCodes(package.Validate()).ShouldBe([IssueCodes.AdhkarUnknownChapter]);
    }

    [Fact]
    public void Position_gap_is_ADH006()
    {
        using var package = Build(items:
        [
            DefaultItems[0],
            """{"id":76,"chapterId":27,"position":3,"text":"synthetic","repeat":1}""",
            DefaultItems[2],
        ]);

        ErrorCodes(package.Validate()).ShouldBe([IssueCodes.AdhkarItemPosition]);
    }

    [Theory]
    [InlineData("\"\"")]
    [InlineData("\"   \"")]
    [InlineData("\"bad \\u0007 bell\"")]
    [InlineData("\"broken \\uFFFD text\"")]
    public void Invalid_item_text_is_ADH007(string text)
    {
        using var package = Build(items: [.. DefaultItems[..2], $$"""{"id":1,"chapterId":1,"position":1,"text":{{text}},"repeat":1}"""]);

        ErrorCodes(package.Validate()).ShouldBe([IssueCodes.AdhkarItemText]);
    }

    [Fact]
    public void Chapter_without_items_is_ADH008()
    {
        using var package = Build(items: DefaultItems[..2]);

        ErrorCodes(package.Validate()).ShouldBe([IssueCodes.AdhkarEmptyChapter]);
    }

    [Fact]
    public void Padded_text_is_kept_and_only_warned_ADH009()
    {
        using var package = Build(items: [.. DefaultItems[..2], """{"id":1,"chapterId":1,"position":1,"text":" synthetic padded ","repeat":1}"""]);

        var report = package.Validate();

        report.IsValid.ShouldBeTrue();
        report.Issues.Select(i => i.Code).ShouldBe([IssueCodes.AdhkarPaddedText]);
    }
}
