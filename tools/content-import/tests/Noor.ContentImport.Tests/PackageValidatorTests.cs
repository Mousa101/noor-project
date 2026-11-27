using System.Text;
using Shouldly;

namespace Noor.ContentImport.Tests;

public sealed class PackageValidatorTests
{
    private static string[] ErrorCodes(ValidationReport report) =>
        report.Issues.Where(i => i.Severity == IssueSeverity.Error).Select(i => i.Code).Distinct().ToArray();

    [Fact]
    public void Synthetic_quran_text_package_is_valid()
    {
        using var package = SyntheticPackage.QuranText();

        var report = package.Validate();

        report.Issues.ShouldBeEmpty();
        report.IsValid.ShouldBeTrue();
        report.Manifest!.Kind.ShouldBe(ContentKind.QuranText);
    }

    [Fact]
    public void Package_sha256_is_the_sha256_of_the_manifest_bytes()
    {
        using var package = SyntheticPackage.QuranText();

        var report = package.Validate();

        var expected = PackagePaths.Sha256Hex(File.ReadAllBytes(Path.Combine(package.Root, "manifest.json")));
        report.PackageSha256.ShouldBe(expected);
        report.PackageSha256!.Length.ShouldBe(64);
    }

    [Fact]
    public void Missing_manifest_is_PKG001()
    {
        var dir = Directory.CreateTempSubdirectory("noor-content-test-").FullName;
        try
        {
            var report = PackageValidator.Validate(dir);
            report.IsValid.ShouldBeFalse();
            ErrorCodes(report).ShouldBe([IssueCodes.ManifestMissing]);
        }
        finally
        {
            Directory.Delete(dir, true);
        }
    }

    [Theory]
    [InlineData("{ not json")]
    [InlineData("""{"format":"noor-content-package","formatVersion":1}""")]
    public void Malformed_or_incomplete_manifest_is_PKG002(string json)
    {
        using var package = SyntheticPackage.QuranText();
        package.WriteData("manifest.json", json);

        var report = package.Validate();

        report.IsValid.ShouldBeFalse();
        report.Manifest.ShouldBeNull();
        ErrorCodes(report).ShouldBe([IssueCodes.ManifestInvalid]);
    }

    [Theory]
    [InlineData("\"kind\": \"QuranText\"", "\"kind\": \"QuranText\", \"extra\": true")]
    [InlineData("\"kind\": \"QuranText\"", "\"kind\": 0")]
    [InlineData("\"license\": \"Test only\"", "\"license\": null")]
    [InlineData("\"formatVersion\": 1,", "\"formatVersion\": 1, // comment\n")]
    public void Manifest_parsing_is_strict(string find, string replace)
    {
        using var package = SyntheticPackage.QuranText();
        package.WriteData("manifest.json", package.ReadManifest().Replace(find, replace, StringComparison.Ordinal));

        var report = package.Validate();

        ErrorCodes(report).ShouldBe([IssueCodes.ManifestInvalid]);
    }

    [Theory]
    [InlineData("\"formatVersion\": 1", "\"formatVersion\": 2")]
    [InlineData("\"format\": \"noor-content-package\"", "\"format\": \"zip\"")]
    [InlineData("\"packageId\": \"synthetic-test-package\"", "\"packageId\": \"Bad Id\"")]
    [InlineData("\"version\": \"1.0.0\"", "\"version\": \"1.0\"")]
    [InlineData("\"license\": \"Test only\"", "\"license\": \"  \"")]
    [InlineData("\"attribution\": \"None\"", "\"attribution\": \"\"")]
    [InlineData("\"url\": \"https://example.invalid/synthetic\"", "\"url\": \"ftp://example.invalid\"")]
    [InlineData("\"retrievedAt\": \"2026-01-01\"", "\"retrievedAt\": \"2999-01-01\"")]
    public void Invalid_header_fields_are_PKG002(string find, string replace)
    {
        using var package = SyntheticPackage.QuranText();
        package.WriteData("manifest.json", package.ReadManifest().Replace(find, replace, StringComparison.Ordinal));

        var report = package.Validate();

        report.Manifest.ShouldNotBeNull();
        report.IsValid.ShouldBeFalse();
        ErrorCodes(report).ShouldContain(IssueCodes.ManifestInvalid);
    }

    [Fact]
    public void Missing_license_url_is_only_a_warning()
    {
        using var package = SyntheticPackage.QuranText(seal: false);
        package.WriteData("manifest.json", package.ReadManifest().Replace(
            "\"licenseUrl\": \"https://example.invalid/licence\",", string.Empty, StringComparison.Ordinal));
        package.Seal();

        var report = package.Validate();

        report.IsValid.ShouldBeTrue();
        report.Issues.ShouldHaveSingleItem().Severity.ShouldBe(IssueSeverity.Warning);
    }

    [Theory]
    [InlineData("../outside.json")]
    [InlineData("/data/abs.json")]
    [InlineData("data\\win.json")]
    [InlineData("other/file.json")]
    [InlineData("data/./x.json")]
    [InlineData("data//x.json")]
    [InlineData("data/مرحبا.json")]
    [InlineData("C:/data/x.json")]
    public void Unsafe_paths_are_PKG003(string path)
    {
        PackagePaths.Problem(path).ShouldNotBeNull();

        using var package = SyntheticPackage.QuranText();
        package.WriteData("manifest.json", package.ReadManifest().Replace(
            SyntheticPackage.SurahsPath, path.Replace("\\", "\\\\", StringComparison.Ordinal), StringComparison.Ordinal));

        var report = package.Validate();

        ErrorCodes(report).ShouldContain(IssueCodes.UnsafePath);
    }

    [Fact]
    public void Listed_file_that_does_not_exist_is_PKG004()
    {
        using var package = SyntheticPackage.QuranText();
        File.Delete(Path.Combine(package.Root, "data", "verses.jsonl"));

        var report = package.Validate();

        ErrorCodes(report).ShouldBe([IssueCodes.FileMissing]);
        report.Issues.ShouldContain(i => i.Code == IssueCodes.KindRulesSkipped);
    }

    [Fact]
    public void Changed_size_is_PKG005()
    {
        using var package = SyntheticPackage.QuranText();
        File.AppendAllText(Path.Combine(package.Root, "data", "verses.jsonl"), "x");

        ErrorCodes(package.Validate()).ShouldBe([IssueCodes.SizeMismatch]);
    }

    [Fact]
    public void Same_size_tampering_is_caught_by_the_checksum_PKG006()
    {
        using var package = SyntheticPackage.QuranText();
        var path = Path.Combine(package.Root, "data", "verses.jsonl");
        var bytes = File.ReadAllBytes(path);
        var index = Array.IndexOf(bytes, (byte)'p'); // first letter of "placeholder"
        bytes[index] = (byte)'P';
        File.WriteAllBytes(path, bytes);

        var report = package.Validate();

        ErrorCodes(report).ShouldBe([IssueCodes.ChecksumMismatch]);
        report.Issues.ShouldContain(i => i.Code == IssueCodes.KindRulesSkipped);
    }

    [Theory]
    [InlineData("data/extra.json")]
    [InlineData("notes.txt")]
    [InlineData("data/nested/hidden.bin")]
    public void Unlisted_files_are_PKG007(string path)
    {
        using var package = SyntheticPackage.QuranText();
        package.WriteData(path, "{}");

        var report = package.Validate();

        ErrorCodes(report).ShouldBe([IssueCodes.UnlistedFile]);
        report.Issues.ShouldContain(i => i.Path == path);
    }

    [Fact]
    public void Byte_order_mark_is_PKG008()
    {
        using var package = SyntheticPackage.QuranText(seal: false);
        var surahs = File.ReadAllBytes(Path.Combine(package.Root, "data", "surahs.json"));
        package.WriteBytes(SyntheticPackage.SurahsPath, [.. Encoding.UTF8.Preamble, .. surahs]);
        package.Seal();

        ErrorCodes(package.Validate()).ShouldBe([IssueCodes.TextEncoding]);
    }

    [Fact]
    public void Invalid_utf8_is_PKG008()
    {
        using var package = SyntheticPackage.QuranText(seal: false);
        package.WriteBytes(SyntheticPackage.SurahsPath, [(byte)'[', 0xC3, 0x28, (byte)']']);
        package.Seal();

        ErrorCodes(package.Validate()).ShouldBe([IssueCodes.TextEncoding]);
    }

    [Fact]
    public void Manifest_with_byte_order_mark_is_PKG008()
    {
        using var package = SyntheticPackage.QuranText();
        package.WriteBytes("manifest.json", [.. Encoding.UTF8.Preamble, .. File.ReadAllBytes(Path.Combine(package.Root, "manifest.json"))]);

        ErrorCodes(package.Validate()).ShouldBe([IssueCodes.TextEncoding]);
    }

    [Theory]
    [InlineData(ContentKind.Tafsir)]
    [InlineData(ContentKind.Mushaf)]
    [InlineData(ContentKind.Adhkar)]
    [InlineData(ContentKind.Timings)]
    [InlineData(ContentKind.Translation)]
    public void Kinds_without_rules_are_rejected_PKG009(ContentKind kind)
    {
        using var package = SyntheticPackage.QuranText(kind: kind.ToString());

        var report = package.Validate();

        report.IsValid.ShouldBeFalse();
        ErrorCodes(report).ShouldBe([IssueCodes.KindNotSupported]);
    }

    [Theory]
    [InlineData("\"Warsh\"")]
    [InlineData("\"hafs\"")]
    public void Other_riwayat_are_PKG010(string riwayah)
    {
        using var package = SyntheticPackage.QuranText(riwayah: riwayah);

        ErrorCodes(package.Validate()).ShouldBe([IssueCodes.RiwayahNotSupported]);
    }

    [Fact]
    public void Quran_text_without_riwayah_is_PKG010()
    {
        using var package = SyntheticPackage.QuranText(riwayah: "null");

        ErrorCodes(package.Validate()).ShouldBe([IssueCodes.RiwayahNotSupported]);
    }

    [Fact]
    public void Path_listed_twice_ignoring_case_is_PKG011()
    {
        using var package = SyntheticPackage.QuranText(seal: false);
        package.WriteManifest("QuranText", "\"Hafs\"", [
            ("surahs", SyntheticPackage.SurahsPath),
            ("verses", SyntheticPackage.VersesPath),
            ("extra", "data/Surahs.json"),
        ]);

        ErrorCodes(package.Validate()).ShouldContain(IssueCodes.DuplicateEntry);
    }

    [Fact]
    public void Role_used_twice_is_PKG011()
    {
        using var package = SyntheticPackage.QuranText(seal: false);
        package.WriteManifest("QuranText", "\"Hafs\"", [("surahs", SyntheticPackage.SurahsPath), ("surahs", SyntheticPackage.VersesPath)]);
        package.Seal();

        ErrorCodes(package.Validate()).ShouldBe([IssueCodes.DuplicateEntry]);
    }

    [Fact]
    public void Issue_list_is_capped_PKG999()
    {
        using var package = SyntheticPackage.QuranText(seal: false);
        for (var i = 0; i < 20; i++)
        {
            package.WriteData($"data/junk{i}.json", "{}");
        }

        var report = PackageValidator.Validate(package.Root, maxIssues: 5);

        report.Issues.Count.ShouldBe(6);
        report.Issues[^1].Code.ShouldBe(IssueCodes.TooManyIssues);
        report.IsValid.ShouldBeFalse();
    }

    [Fact]
    public void Validation_never_modifies_the_package()
    {
        using var package = SyntheticPackage.QuranText();
        var before = Directory.GetFiles(package.Root, "*", SearchOption.AllDirectories)
            .ToDictionary(f => f, PackagePaths.Sha256Hex);

        _ = package.Validate();

        var after = Directory.GetFiles(package.Root, "*", SearchOption.AllDirectories)
            .ToDictionary(f => f, PackagePaths.Sha256Hex);
        after.ShouldBe(before);
    }
}
