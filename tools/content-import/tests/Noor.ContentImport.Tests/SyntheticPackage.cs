using System.Text;

namespace Noor.ContentImport.Tests;

/// <summary>
/// Builds SYNTHETIC packages in a temporary folder. Nothing here is Quranic data: the surah names,
/// the per-surah ayah counts (80 × 55 + 34 × 54 = 6236) and the verse text are placeholders that
/// only satisfy the structural totals. Never copy them into a real package.
/// </summary>
internal sealed class SyntheticPackage : IDisposable
{
    public const string SurahsPath = "data/surahs.json";
    public const string VersesPath = "data/verses.jsonl";

    private SyntheticPackage(string root) => Root = root;

    public string Root { get; }

    public static int SyntheticAyahCount(int surah) => surah <= 80 ? 55 : 54;

    public static SyntheticPackage QuranText(
        Func<int, string>? surahLine = null,
        Func<int, int, int, string?>? verseLine = null,
        string riwayah = "\"Hafs\"",
        string kind = "QuranText",
        bool seal = true)
    {
        var package = new SyntheticPackage(Directory.CreateTempSubdirectory("noor-content-test-").FullName);
        Directory.CreateDirectory(Path.Combine(package.Root, "data"));

        var surahs = new StringBuilder("[\n");
        for (var s = 1; s <= 114; s++)
        {
            var line = surahLine?.Invoke(s) ?? DefaultSurah(s, SyntheticAyahCount(s));
            surahs.Append("  ").Append(line).Append(s < 114 ? ",\n" : "\n");
        }

        surahs.Append("]\n");
        package.WriteData(SurahsPath, surahs.ToString());

        var verses = new StringBuilder();
        var verseId = 0;
        for (var s = 1; s <= 114; s++)
        {
            for (var a = 1; a <= SyntheticAyahCount(s); a++)
            {
                verseId++;
                var line = verseLine is null ? DefaultVerse(verseId, s, a) : verseLine(verseId, s, a);
                if (line is not null)
                {
                    verses.Append(line).Append('\n');
                }
            }
        }

        package.WriteData(VersesPath, verses.ToString());
        package.WriteManifest(kind, riwayah, [("surahs", SurahsPath), ("verses", VersesPath)]);

        if (seal)
        {
            package.Seal();
        }

        return package;
    }

    /// <summary>An empty package folder; the caller writes the data files and the manifest.</summary>
    public static SyntheticPackage Empty() =>
        new(Directory.CreateTempSubdirectory("noor-content-test-").FullName);

    public static string DefaultSurah(int s, int ayahCount) =>
        $"{{\"number\": {s}, \"nameArabic\": \"synthetic-{s}\", \"revelationType\": \"Makki\", \"ayahCount\": {ayahCount}}}";

    public static string DefaultVerse(int verseId, int s, int a) =>
        $"{{\"verseId\":{verseId},\"surah\":{s},\"ayah\":{a},\"textUthmani\":\"synthetic placeholder {s}:{a}\"}}";

    public void WriteData(string packagePath, string content) => WriteBytes(packagePath, new UTF8Encoding(false).GetBytes(content));

    public void WriteBytes(string packagePath, byte[] bytes)
    {
        var full = Path.Combine(Root, packagePath.Replace('/', Path.DirectorySeparatorChar));
        Directory.CreateDirectory(Path.GetDirectoryName(full)!);
        File.WriteAllBytes(full, bytes);
    }

    public void WriteManifest(string kind, string riwayah, IEnumerable<(string Role, string Path)> files, string? overrideJson = null)
    {
        var entries = string.Join(",\n", files.Select(f =>
            $"    {{\"path\": \"{f.Path}\", \"role\": \"{f.Role}\", \"sha256\": \"{new string('0', 64)}\", \"bytes\": 0}}"));
        var json = overrideJson ?? $$"""
            {
              "format": "noor-content-package",
              "formatVersion": 1,
              "kind": "{{kind}}",
              "packageId": "synthetic-test-package",
              "version": "1.0.0",
              "riwayah": {{riwayah}},
              "description": "Synthetic test fixture. Not Quranic data.",
              "source": {
                "name": "Synthetic fixture",
                "url": "https://example.invalid/synthetic",
                "license": "Test only",
                "licenseUrl": "https://example.invalid/licence",
                "attribution": "None",
                "retrievedAt": "2026-01-01"
              },
              "files": [
            {{entries}}
              ]
            }
            """;
        WriteData("manifest.json", json + "\n");
    }

    public string ReadManifest() => File.ReadAllText(Path.Combine(Root, "manifest.json"));

    public void Seal()
    {
        var result = PackageSealer.Seal(Root);
        if (!result.Succeeded)
        {
            throw new InvalidOperationException(string.Join("; ", result.Messages));
        }
    }

    public ValidationReport Validate() => PackageValidator.Validate(Root);

    public void Dispose()
    {
        try
        {
            Directory.Delete(Root, recursive: true);
        }
        catch (IOException)
        {
            // Best effort cleanup of a temp folder.
        }
    }
}
