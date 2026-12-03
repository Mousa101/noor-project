using System.Globalization;
using System.Text;
using System.Text.Json;
using System.Text.RegularExpressions;

namespace Noor.ContentImport;

/// <summary>
/// Validates a content package directory: manifest schema, path safety, file sizes and SHA-256 checksums,
/// no unlisted files, strict UTF-8, then the rules of the package kind (fail-closed for kinds without rules).
/// Validation only reads; it never modifies the package or normalises its text.
/// </summary>
public static partial class PackageValidator
{
    public const int DefaultMaxIssues = 200;

    /// <summary>The only riwayah confirmed for launch (DATABASE_DESIGN §2, D-22).</summary>
    public const string SupportedRiwayah = "Hafs";

    private static readonly UTF8Encoding StrictUtf8 = new(encoderShouldEmitUTF8Identifier: false, throwOnInvalidBytes: true);

    private static readonly Dictionary<ContentKind, IKindValidator> KindValidators =
        new IKindValidator[] { new QuranTextValidator(), new AdhkarValidator(), new TafsirValidator() }.ToDictionary(v => v.Kind);

    public static IReadOnlyCollection<ContentKind> SupportedKinds => KindValidators.Keys;

    public static ValidationReport Validate(string packageDirectory, int maxIssues = DefaultMaxIssues)
    {
        var root = Path.GetFullPath(packageDirectory);
        var issues = new IssueCollector(maxIssues);

        var manifestPath = Path.Combine(root, PackageManifest.FileName);
        if (!Directory.Exists(root) || !File.Exists(manifestPath))
        {
            issues.Error(IssueCodes.ManifestMissing, $"{PackageManifest.FileName} was not found.", PackageManifest.FileName);
            return Report(root, null, null, issues);
        }

        var manifestBytes = File.ReadAllBytes(manifestPath);
        var packageSha256 = PackagePaths.Sha256Hex(manifestBytes);

        if (!CheckUtf8(manifestBytes, PackageManifest.FileName, issues))
        {
            return Report(root, null, packageSha256, issues);
        }

        var manifest = ReadManifest(manifestBytes, issues);
        if (manifest is null)
        {
            return Report(root, null, packageSha256, issues);
        }

        CheckHeader(manifest, issues);
        var safeFiles = CheckFileEntries(manifest, issues);
        CheckFiles(root, safeFiles, issues);
        CheckUnlistedFiles(root, manifest, issues);

        if (issues.HasErrors)
        {
            issues.Warning(IssueCodes.KindRulesSkipped, $"{manifest.Kind} rules were not run because the package failed the checks above.");
        }
        else if (KindValidators.TryGetValue(manifest.Kind, out var kindValidator))
        {
            kindValidator.Validate(new PackageContext(root, manifest), issues);
        }
        else
        {
            issues.Error(IssueCodes.KindNotSupported, $"No validation rules exist yet for kind {manifest.Kind}; it cannot be accepted.");
        }

        return Report(root, manifest, packageSha256, issues);
    }

    internal static PackageManifest? ReadManifest(byte[] manifestBytes, IssueCollector issues)
    {
        try
        {
            var manifest = JsonSerializer.Deserialize<PackageManifest>(manifestBytes, PackageJson.Options);
            if (manifest is null)
            {
                issues.Error(IssueCodes.ManifestInvalid, "The manifest is null.", PackageManifest.FileName);
                return null;
            }

            if (manifest.Files.Any(f => f is null))
            {
                issues.Error(IssueCodes.ManifestInvalid, "files contains a null entry.", PackageManifest.FileName);
                return null;
            }

            return manifest;
        }
        catch (JsonException ex)
        {
            issues.Error(IssueCodes.ManifestInvalid, $"The manifest does not match the schema: {ex.Message}", PackageManifest.FileName);
            return null;
        }
    }

    private static void CheckHeader(PackageManifest m, IssueCollector issues)
    {
        const string at = PackageManifest.FileName;

        if (m.Format != PackageManifest.FormatName)
        {
            issues.Error(IssueCodes.ManifestInvalid, $"format must be \"{PackageManifest.FormatName}\".", at);
        }

        if (m.FormatVersion != PackageManifest.CurrentFormatVersion)
        {
            issues.Error(IssueCodes.ManifestInvalid, $"formatVersion {m.FormatVersion} is not supported (expected {PackageManifest.CurrentFormatVersion}).", at);
        }

        if (!Enum.IsDefined(m.Kind))
        {
            issues.Error(IssueCodes.ManifestInvalid, "kind is not a known content kind.", at);
        }

        if (m.PackageId.Length is < 3 or > 64 || !PackageIdPattern().IsMatch(m.PackageId))
        {
            issues.Error(IssueCodes.ManifestInvalid, "packageId must be 3–64 characters of lowercase letters and digits separated by '.' or '-'.", at);
        }

        if (!SemVerPattern().IsMatch(m.Version))
        {
            issues.Error(IssueCodes.ManifestInvalid, "version must be MAJOR.MINOR.PATCH.", at);
        }

        if (m.Riwayah is not null && m.Riwayah != SupportedRiwayah)
        {
            issues.Error(IssueCodes.RiwayahNotSupported, $"riwayah \"{m.Riwayah}\" is not supported; only {SupportedRiwayah} is (D-22).", at);
        }

        var s = m.Source;
        RequireText(s.Name, "source.name", issues);
        RequireText(s.License, "source.license", issues);
        RequireText(s.Attribution, "source.attribution", issues);
        RequireHttpUrl(s.Url, "source.url", issues);
        if (s.LicenseUrl is not null)
        {
            RequireHttpUrl(s.LicenseUrl, "source.licenseUrl", issues);
        }
        else
        {
            issues.Warning(IssueCodes.ManifestInvalid, "source.licenseUrl is missing; link the licence text if one exists.", at);
        }

        if (s.RetrievedAt > DateOnly.FromDateTime(DateTime.UtcNow))
        {
            issues.Error(IssueCodes.ManifestInvalid, "source.retrievedAt is in the future.", at);
        }

        if (m.Files.Count == 0)
        {
            issues.Error(IssueCodes.ManifestInvalid, "files is empty.", at);
        }
    }

    /// <summary>Checks each file entry; returns the entries whose paths are safe to open.</summary>
    private static List<PackageFile> CheckFileEntries(PackageManifest m, IssueCollector issues)
    {
        const string at = PackageManifest.FileName;
        var safe = new List<PackageFile>();
        var paths = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
        var roles = new HashSet<string>(StringComparer.Ordinal);

        foreach (var file in m.Files)
        {
            if (PackagePaths.Problem(file.Path) is { } problem)
            {
                issues.Error(IssueCodes.UnsafePath, $"\"{file.Path}\": {problem}.", at);
                continue;
            }

            if (!paths.Add(file.Path))
            {
                issues.Error(IssueCodes.DuplicateEntry, $"\"{file.Path}\" is listed more than once (paths are compared case-insensitively).", at);
                continue;
            }

            if (!RolePattern().IsMatch(file.Role))
            {
                issues.Error(IssueCodes.ManifestInvalid, $"\"{file.Path}\": role must be lowercase letters, digits and '-'.", at);
            }
            else if (!roles.Add(file.Role))
            {
                issues.Error(IssueCodes.DuplicateEntry, $"role \"{file.Role}\" is used by more than one file.", at);
            }

            if (!Sha256Pattern().IsMatch(file.Sha256))
            {
                issues.Error(IssueCodes.ManifestInvalid, $"\"{file.Path}\": sha256 must be 64 lowercase hex characters.", at);
            }

            if (file.Bytes < 0)
            {
                issues.Error(IssueCodes.ManifestInvalid, $"\"{file.Path}\": bytes must not be negative.", at);
            }

            safe.Add(file);
        }

        return safe;
    }

    private static void CheckFiles(string root, List<PackageFile> files, IssueCollector issues)
    {
        foreach (var file in files)
        {
            var fullPath = PackagePaths.ToFullPath(root, file.Path);
            if (!File.Exists(fullPath))
            {
                issues.Error(IssueCodes.FileMissing, "The file is listed in the manifest but does not exist.", file.Path);
                continue;
            }

            if (HasLinkOnPath(root, fullPath))
            {
                issues.Error(IssueCodes.UnsafePath, "The file, or a folder above it, is a symbolic link or junction.", file.Path);
                continue;
            }

            var length = new FileInfo(fullPath).Length;
            if (length != file.Bytes)
            {
                issues.Error(IssueCodes.SizeMismatch, $"Size is {length.ToString(CultureInfo.InvariantCulture)} bytes; the manifest says {file.Bytes.ToString(CultureInfo.InvariantCulture)}.", file.Path);
                continue;
            }

            var actual = PackagePaths.Sha256Hex(fullPath);
            if (!string.Equals(actual, file.Sha256, StringComparison.Ordinal))
            {
                issues.Error(IssueCodes.ChecksumMismatch, $"SHA-256 is {actual}; the manifest says {file.Sha256}.", file.Path);
                continue;
            }

            if (PackagePaths.IsTextFile(file.Path))
            {
                CheckUtf8(File.ReadAllBytes(fullPath), file.Path, issues);
            }
        }
    }

    private static void CheckUnlistedFiles(string root, PackageManifest m, IssueCollector issues)
    {
        var listed = new HashSet<string>(m.Files.Select(f => f.Path), StringComparer.OrdinalIgnoreCase)
        {
            PackageManifest.FileName,
        };

        var pending = new Stack<DirectoryInfo>();
        pending.Push(new DirectoryInfo(root));
        while (pending.Count > 0)
        {
            foreach (var entry in pending.Pop().EnumerateFileSystemInfos())
            {
                var packagePath = PackagePaths.ToPackagePath(root, entry.FullName);
                var isLink = entry.LinkTarget is not null || entry.Attributes.HasFlag(FileAttributes.ReparsePoint);

                if (entry is DirectoryInfo directory)
                {
                    if (isLink)
                    {
                        issues.Error(IssueCodes.UnsafePath, "Folder is a symbolic link or junction.", packagePath);
                    }
                    else
                    {
                        pending.Push(directory);
                    }
                }
                else if (!listed.Contains(packagePath))
                {
                    issues.Error(IssueCodes.UnlistedFile, "The file is not listed in the manifest.", packagePath);
                }
            }
        }
    }

    private static bool HasLinkOnPath(string root, string fullPath)
    {
        FileSystemInfo? current = new FileInfo(fullPath);
        while (current is not null && current.FullName.Length > root.Length)
        {
            if (current.LinkTarget is not null || current.Attributes.HasFlag(FileAttributes.ReparsePoint))
            {
                return true;
            }

            current = current is FileInfo f ? f.Directory : ((DirectoryInfo)current).Parent;
        }

        return false;
    }

    /// <summary>Text files must be strict UTF-8 without a byte-order mark.</summary>
    private static bool CheckUtf8(byte[] bytes, string packagePath, IssueCollector issues)
    {
        if (bytes.AsSpan().StartsWith(Encoding.UTF8.Preamble))
        {
            issues.Error(IssueCodes.TextEncoding, "The file starts with a UTF-8 byte-order mark; remove it.", packagePath);
            return false;
        }

        try
        {
            _ = StrictUtf8.GetCharCount(bytes);
            return true;
        }
        catch (DecoderFallbackException)
        {
            issues.Error(IssueCodes.TextEncoding, "The file is not valid UTF-8.", packagePath);
            return false;
        }
    }

    private static void RequireText(string value, string field, IssueCollector issues)
    {
        if (string.IsNullOrWhiteSpace(value))
        {
            issues.Error(IssueCodes.ManifestInvalid, $"{field} is required.", PackageManifest.FileName);
        }
    }

    private static void RequireHttpUrl(string value, string field, IssueCollector issues)
    {
        if (!Uri.TryCreate(value, UriKind.Absolute, out var uri) || (uri.Scheme != Uri.UriSchemeHttps && uri.Scheme != Uri.UriSchemeHttp))
        {
            issues.Error(IssueCodes.ManifestInvalid, $"{field} must be an absolute http(s) URL.", PackageManifest.FileName);
        }
    }

    private static ValidationReport Report(string root, PackageManifest? manifest, string? sha256, IssueCollector issues) => new()
    {
        PackageDirectory = root,
        Manifest = manifest,
        PackageSha256 = sha256,
        Issues = issues.Issues,
    };

    [GeneratedRegex("^[a-z0-9]+(?:[.-][a-z0-9]+)*$")]
    private static partial Regex PackageIdPattern();

    [GeneratedRegex(@"^(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)$")]
    private static partial Regex SemVerPattern();

    [GeneratedRegex("^[a-z][a-z0-9-]*$")]
    private static partial Regex RolePattern();

    [GeneratedRegex("^[0-9a-f]{64}$")]
    private static partial Regex Sha256Pattern();
}

internal sealed record PackageContext(string Root, PackageManifest Manifest)
{
    public string FullPath(PackageFile file) => PackagePaths.ToFullPath(Root, file.Path);
}

/// <summary>Rules for one content kind. Runs only after the package passed every integrity check.</summary>
internal interface IKindValidator
{
    ContentKind Kind { get; }

    void Validate(PackageContext package, IssueCollector issues);
}
