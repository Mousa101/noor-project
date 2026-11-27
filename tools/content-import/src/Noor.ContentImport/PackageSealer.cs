using System.Globalization;
using System.Text.Json;

namespace Noor.ContentImport;

public sealed record SealResult(bool Succeeded, string? PackageSha256, IReadOnlyList<string> Messages);

/// <summary>
/// Fills in <c>bytes</c> and <c>sha256</c> for every file the manifest already lists and rewrites
/// <c>manifest.json</c>. It does not add or remove entries, and it does not check content rules:
/// run <see cref="PackageValidator"/> afterwards.
/// </summary>
public static class PackageSealer
{
    public static SealResult Seal(string packageDirectory)
    {
        var root = Path.GetFullPath(packageDirectory);
        var manifestPath = Path.Combine(root, PackageManifest.FileName);
        var messages = new List<string>();

        if (!File.Exists(manifestPath))
        {
            return Fail($"{PackageManifest.FileName} was not found in {root}.");
        }

        var collector = new IssueCollector(PackageValidator.DefaultMaxIssues);
        var manifest = PackageValidator.ReadManifest(File.ReadAllBytes(manifestPath), collector);
        if (manifest is null)
        {
            return new SealResult(false, null, collector.Issues.Select(i => i.Message).ToList());
        }

        var sealedFiles = new List<PackageFile>(manifest.Files.Count);
        foreach (var file in manifest.Files)
        {
            if (PackagePaths.Problem(file.Path) is { } problem)
            {
                return Fail($"\"{file.Path}\": {problem}.");
            }

            var fullPath = PackagePaths.ToFullPath(root, file.Path);
            if (!File.Exists(fullPath))
            {
                return Fail($"\"{file.Path}\" is listed but does not exist.");
            }

            var sealedFile = file with
            {
                Bytes = new FileInfo(fullPath).Length,
                Sha256 = PackagePaths.Sha256Hex(fullPath),
            };
            messages.Add($"{sealedFile.Path}  {sealedFile.Sha256}  {sealedFile.Bytes.ToString(CultureInfo.InvariantCulture)} bytes");
            sealedFiles.Add(sealedFile);
        }

        var bytes = JsonSerializer.SerializeToUtf8Bytes(manifest with { Files = sealedFiles }, PackageJson.Options);
        bytes = [.. bytes, (byte)'\n'];
        File.WriteAllBytes(manifestPath, bytes);

        return new SealResult(true, PackagePaths.Sha256Hex(bytes), messages);

        SealResult Fail(string message) => new(false, null, [message]);
    }
}
