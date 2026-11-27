using System.Security.Cryptography;

namespace Noor.ContentImport;

internal static class PackagePaths
{
    public const string DataDirectory = "data";

    /// <summary>
    /// A package path is relative, uses '/', lives under <c>data/</c>, and contains only
    /// ASCII letters, digits, '.', '_' and '-' per segment (no "." or ".." segments).
    /// Returns null when the path is acceptable.
    /// </summary>
    public static string? Problem(string path)
    {
        if (string.IsNullOrEmpty(path))
        {
            return "path is empty";
        }

        if (path.Contains('\\', StringComparison.Ordinal))
        {
            return "path must use '/' separators";
        }

        if (path.StartsWith('/') || path.Contains(':', StringComparison.Ordinal))
        {
            return "path must be relative";
        }

        var segments = path.Split('/');
        if (segments.Length < 2 || segments[0] != DataDirectory)
        {
            return "path must be inside data/";
        }

        foreach (var segment in segments)
        {
            if (segment.Length == 0 || segment == "." || segment == "..")
            {
                return "path has an empty, '.' or '..' segment";
            }

            if (!segment.All(c => char.IsAsciiLetterOrDigit(c) || c is '.' or '_' or '-'))
            {
                return "path segments may contain only ASCII letters, digits, '.', '_' and '-'";
            }
        }

        return null;
    }

    public static string ToFullPath(string packageRoot, string packagePath) =>
        Path.GetFullPath(Path.Combine(packageRoot, packagePath.Replace('/', Path.DirectorySeparatorChar)));

    public static string ToPackagePath(string packageRoot, string fullPath) =>
        Path.GetRelativePath(packageRoot, fullPath).Replace(Path.DirectorySeparatorChar, '/');

    public static bool IsTextFile(string path) =>
        Path.GetExtension(path).ToUpperInvariant() is ".JSON" or ".JSONL" or ".TXT" or ".CSV" or ".TSV" or ".XML";

    public static string Sha256Hex(ReadOnlySpan<byte> bytes) =>
        Convert.ToHexStringLower(SHA256.HashData(bytes));

    public static string Sha256Hex(string filePath)
    {
        using var stream = File.OpenRead(filePath);
        return Convert.ToHexStringLower(SHA256.HashData(stream));
    }
}
