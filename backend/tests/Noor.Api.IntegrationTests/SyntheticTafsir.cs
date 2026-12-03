using System.Text;
using Noor.ContentImport;

namespace Noor.Api.IntegrationTests;

/// <summary>
/// A SYNTHETIC Tafsir package for the API under test, imported at startup through the real importer. The book
/// id is a catalogue id ("saadi") so the import is accepted; the texts are placeholders, not commentary.
/// </summary>
internal static class SyntheticTafsir
{
    public const string BookId = "saadi";

    public static string CreateImportDirectory()
    {
        var root = Directory.CreateTempSubdirectory("noor-tafsir-import-").FullName;
        var dir = Path.Combine(root, "tafsir-saadi");
        Directory.CreateDirectory(Path.Combine(dir, "data"));
        var utf8 = new UTF8Encoding(false);
        File.WriteAllText(Path.Combine(dir, "data", "book.json"), "{\"nameArabic\": \"synthetic\", \"author\": \"synthetic\"}\n", utf8);
        File.WriteAllText(
            Path.Combine(dir, "data", "entries.jsonl"),
            "{\"fromVerseId\":1,\"toVerseId\":1,\"text\":\"synthetic one\"}\n{\"fromVerseId\":2,\"toVerseId\":4,\"text\":\"synthetic range\"}\n",
            utf8);
        var zero = new string('0', 64);
        File.WriteAllText(Path.Combine(dir, "manifest.json"), $$"""
            {
              "format": "noor-content-package",
              "formatVersion": 1,
              "kind": "Tafsir",
              "packageId": "tafsir-saadi-ar",
              "version": "1.0.0",
              "source": {
                "name": "Synthetic fixture",
                "url": "https://example.invalid/tafsir",
                "license": "Test only",
                "licenseUrl": "https://example.invalid/licence",
                "attribution": "Synthetic attribution",
                "retrievedAt": "2026-01-01"
              },
              "files": [
                {"path": "data/book.json", "role": "book", "sha256": "{{zero}}", "bytes": 0},
                {"path": "data/entries.jsonl", "role": "entries", "sha256": "{{zero}}", "bytes": 0}
              ]
            }
            """ + "\n", utf8);
        var sealedResult = PackageSealer.Seal(dir);
        if (!sealedResult.Succeeded)
        {
            throw new InvalidOperationException(string.Join("; ", sealedResult.Messages));
        }

        return root;
    }
}
