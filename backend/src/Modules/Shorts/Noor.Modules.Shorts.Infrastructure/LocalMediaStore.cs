using System.Globalization;
using System.Security.Cryptography;
using System.Text;
using Microsoft.Extensions.Hosting;
using Microsoft.Extensions.Options;
using Noor.Modules.Shorts.Application;

namespace Noor.Modules.Shorts.Infrastructure;

/// <summary>Configuration section <c>Media:Local</c>: the development media store (ADR-041).</summary>
public sealed class LocalMediaOptions
{
    public const string Section = "Media:Local";

    /// <summary>Folder holding one sub-folder per short (<c>{shortId}/master.m3u8</c>, …). Empty disables it.</summary>
    public string? Root { get; set; }

    /// <summary>HMAC key for signed links (at least 32 characters). Never a production secret.</summary>
    public string? SigningKey { get; set; }

    /// <summary>Base of the links, as the phone reaches the API (dev: <c>http://localhost:5080</c> over <c>adb reverse</c>).</summary>
    public string? PublicBaseUrl { get; set; }

    /// <summary>Link lifetime; SHORTS_MODERATION §1.3 allows at most 10 minutes.</summary>
    public int LinkMinutes { get; set; } = 10;
}

/// <summary>
/// Media in a local folder, served by the API through <b>path-scoped signed links</b>:
/// <c>/api/v1/media/s/{expires}/{signature}/{shortId}/{file}</c>, the signature an HMAC of the short's folder and the
/// expiry. An HLS playlist and its segments sit in the same folder and reference each other relatively, so one
/// token covers all of them, as CDN path tokens do. Not available in Production (D-01 chooses the real store).
/// </summary>
public sealed class LocalMediaStore(IOptions<LocalMediaOptions> options, IHostEnvironment environment, TimeProvider clock) : IMediaLinks
{
    public const string RoutePrefix = "/api/v1/media/s";

    private LocalMediaOptions Options => options.Value;

    public bool IsConfigured =>
        !environment.IsProduction()
        && !string.IsNullOrWhiteSpace(Options.Root)
        && Options.SigningKey is { Length: >= 32 }
        && !string.IsNullOrWhiteSpace(Options.PublicBaseUrl);

    public string RootPath => Path.GetFullPath(Options.Root!, environment.ContentRootPath);

    public Uri? Link(string? storageKey, out DateTimeOffset expiresAt)
    {
        expiresAt = clock.GetUtcNow().AddMinutes(Math.Clamp(Options.LinkMinutes, 1, 10));
        if (!IsConfigured || !IsSafeKey(storageKey))
        {
            return null;
        }

        var expires = expiresAt.ToUnixTimeSeconds();
        var scope = storageKey!.Split('/')[0];
        return new Uri($"{Options.PublicBaseUrl!.TrimEnd('/')}{RoutePrefix}/{expires.ToString(CultureInfo.InvariantCulture)}/{Sign(scope, expires)}/{storageKey}");
    }

    /// <summary>The file a signed request points to, or null when the link is expired, tampered or outside the store.</summary>
    public string? Resolve(long expires, string signature, string path)
    {
        if (!IsConfigured || !IsSafeKey(path) || expires < clock.GetUtcNow().ToUnixTimeSeconds())
        {
            return null;
        }

        var expected = Encoding.ASCII.GetBytes(Sign(path.Split('/')[0], expires));
        if (!CryptographicOperations.FixedTimeEquals(expected, Encoding.ASCII.GetBytes(signature)))
        {
            return null;
        }

        var root = RootPath;
        var full = Path.GetFullPath(Path.Combine(root, path.Replace('/', Path.DirectorySeparatorChar)));
        return full.StartsWith(root.TrimEnd(Path.DirectorySeparatorChar) + Path.DirectorySeparatorChar, StringComparison.Ordinal) && File.Exists(full)
            ? full
            : null;
    }

    public static string ContentTypeOf(string path) => Path.GetExtension(path).ToLowerInvariant() switch
    {
        ".m3u8" => "application/vnd.apple.mpegurl",
        ".ts" => "video/mp2t",
        ".m4s" => "video/iso.segment",
        ".mp4" => "video/mp4",
        ".jpg" or ".jpeg" => "image/jpeg",
        ".png" => "image/png",
        _ => "application/octet-stream",
    };

    /// <summary>"{shortId}/name.ext" or "{shortId}/sub/name.ext": no empty, dot-only or back-slashed parts.</summary>
    private static bool IsSafeKey(string? key)
    {
        if (string.IsNullOrEmpty(key) || key.Length > 300 || key.Contains('\\', StringComparison.Ordinal) || key.Contains(':', StringComparison.Ordinal))
        {
            return false;
        }

        var parts = key.Split('/');
        return parts.Length >= 2 && Guid.TryParse(parts[0], out _) && parts.All(p => p.Length > 0 && p != "." && p != "..");
    }

    private string Sign(string scope, long expires)
    {
        using var hmac = new HMACSHA256(Encoding.UTF8.GetBytes(Options.SigningKey!));
        var mac = hmac.ComputeHash(Encoding.UTF8.GetBytes($"{scope}.{expires.ToString(CultureInfo.InvariantCulture)}"));
        return Convert.ToBase64String(mac).TrimEnd('=').Replace('+', '-').Replace('/', '_');
    }
}
