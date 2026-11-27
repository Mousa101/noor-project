using System.Text.Json;
using Noor.ContentImport.Cli;
using Shouldly;

namespace Noor.ContentImport.Tests;

public sealed class SealAndCliTests
{
    private static (int Exit, string Out, string Err) Cli(params string[] args)
    {
        using var stdout = new StringWriter();
        using var stderr = new StringWriter();
        var exit = NoorContentCli.Run(args, stdout, stderr);
        return (exit, stdout.ToString(), stderr.ToString());
    }

    [Fact]
    public void Seal_writes_sizes_and_checksums_of_listed_files()
    {
        using var package = SyntheticPackage.QuranText(seal: false);
        package.Validate().IsValid.ShouldBeFalse();

        var result = PackageSealer.Seal(package.Root);

        result.Succeeded.ShouldBeTrue();
        var manifest = package.Validate().Manifest!;
        var verses = manifest.Files.Single(f => f.Role == "verses");
        verses.Sha256.ShouldBe(PackagePaths.Sha256Hex(Path.Combine(package.Root, "data", "verses.jsonl")));
        verses.Bytes.ShouldBe(new FileInfo(Path.Combine(package.Root, "data", "verses.jsonl")).Length);
        result.PackageSha256.ShouldBe(package.Validate().PackageSha256);
    }

    [Fact]
    public void Seal_is_deterministic()
    {
        using var package = SyntheticPackage.QuranText();
        var first = package.ReadManifest();

        package.Seal();

        package.ReadManifest().ShouldBe(first);
        first.ShouldEndWith("}\n");
        first.ShouldNotContain("\r");
    }

    [Fact]
    public void Seal_refuses_unsafe_or_missing_files()
    {
        using var package = SyntheticPackage.QuranText(seal: false);
        package.WriteManifest("QuranText", "\"Hafs\"", [("surahs", "../escape.json")]);
        PackageSealer.Seal(package.Root).Succeeded.ShouldBeFalse();

        package.WriteManifest("QuranText", "\"Hafs\"", [("surahs", "data/missing.json")]);
        PackageSealer.Seal(package.Root).Succeeded.ShouldBeFalse();
    }

    [Fact]
    public void Validate_exit_code_is_0_for_a_valid_package()
    {
        using var package = SyntheticPackage.QuranText();

        var (exit, output, _) = Cli("validate", package.Root);

        exit.ShouldBe(NoorContentCli.Ok);
        output.ShouldContain("Result: VALID");
        output.ShouldContain(package.Validate().PackageSha256!);
    }

    [Fact]
    public void Validate_exit_code_is_1_and_lists_issues_for_an_invalid_package()
    {
        using var package = SyntheticPackage.QuranText();
        File.AppendAllText(Path.Combine(package.Root, "data", "surahs.json"), " ");

        var (exit, output, _) = Cli("validate", package.Root);

        exit.ShouldBe(NoorContentCli.Invalid);
        output.ShouldContain("ERROR PKG005 data/surahs.json:");
        output.ShouldContain("Result: INVALID");
    }

    [Fact]
    public void Validate_json_output_is_machine_readable()
    {
        using var package = SyntheticPackage.QuranText();
        File.WriteAllText(Path.Combine(package.Root, "stray.txt"), "x");

        var (exit, output, _) = Cli("validate", package.Root, "--json");

        exit.ShouldBe(NoorContentCli.Invalid);
        using var doc = JsonDocument.Parse(output);
        doc.RootElement.GetProperty("isValid").GetBoolean().ShouldBeFalse();
        doc.RootElement.GetProperty("issues")[0].GetProperty("code").GetString().ShouldBe(IssueCodes.UnlistedFile);
        doc.RootElement.GetProperty("issues")[0].GetProperty("severity").GetString().ShouldBe("Error");
    }

    [Fact]
    public void Seal_then_inspect_through_the_cli()
    {
        using var package = SyntheticPackage.QuranText(seal: false);

        var seal = Cli("seal", package.Root);
        var inspect = Cli("inspect", package.Root);

        seal.Exit.ShouldBe(NoorContentCli.Ok);
        seal.Out.ShouldContain("Package SHA-256:");
        inspect.Exit.ShouldBe(NoorContentCli.Ok);
        inspect.Out.ShouldContain("Kind:     QuranText");
        inspect.Out.ShouldContain("Status: valid");
    }

    [Theory]
    [InlineData()]
    [InlineData("frobnicate", "x")]
    [InlineData("validate")]
    [InlineData("validate", "a", "b")]
    [InlineData("seal", "x", "--json")]
    [InlineData("validate", "x", "--force")]
    public void Usage_errors_exit_2(params string[] args)
    {
        Cli(args).Exit.ShouldBe(NoorContentCli.Usage);
    }

    [Fact]
    public void Help_and_version_exit_0()
    {
        Cli("--help").Exit.ShouldBe(NoorContentCli.Ok);
        Cli("--version").Out.ShouldContain("package format v1");
    }
}
