using System.Text.Json;

namespace Noor.Api.IntegrationTests;

/// <summary>
/// A tiny Shorts seed for the tests (the shape tools/shorts-dev-seed writes): two creators, published shorts,
/// one pending review, one removed, series, and placeholder media files.
/// </summary>
public static class SyntheticShorts
{
    public static readonly Guid CreatorA = Guid.Parse("0a000000-0000-4000-a000-00000000000a");
    public static readonly Guid CreatorB = Guid.Parse("0b000000-0000-4000-a000-00000000000b");

    public static readonly Guid A1 = Id(1);
    public static readonly Guid A2 = Id(2);
    public static readonly Guid A3 = Id(3);
    public static readonly Guid B1 = Id(4);
    public static readonly Guid B2 = Id(5);
    public static readonly Guid Pending = Id(6);
    public static readonly Guid Removed = Id(7);

    public static readonly Guid FeaturedSeries = Guid.Parse("5e000000-0000-4000-a000-000000000001");

    public const string SigningKey = "integration-tests-media-signing-key-000000";

    public const string SegmentBytes = "not really a video segment";

    public static string Root { get; } = Directory.CreateTempSubdirectory("noor-shorts-").FullName;

    public static string MediaRoot => Path.Combine(Root, "media");

    public static string CreateManifest()
    {
        var shorts = new List<object>
        {
            Short(A1, CreatorA, "Published", picked: true, "تجربة أ١", 1, 7, "tranquility", ageDays: 3, views: 50),
            Short(A2, CreatorA, "Published", picked: true, "تجربة أ٢", 8, 12, "stories", ageDays: 2, views: 500),
            Short(A3, CreatorA, "Published", picked: false, "بحث خاص", 6222, 6225, "stories", ageDays: 1, views: 5),
            Short(B1, CreatorB, "Published", picked: true, "تجربة ب١", 255 + 7, 262, "healing", ageDays: 0, views: 10),
            Short(B2, CreatorB, "Published", picked: false, "تجربة ب٢", 13, 20, "rulings", ageDays: 4, views: 1),
            Short(Pending, CreatorA, "PendingReview", picked: true, "لم يُراجع", 1, 7, "tranquility", ageDays: 0, views: 0),
            Short(Removed, CreatorA, "Removed", picked: true, "محذوف", 1, 7, "tranquility", ageDays: 0, views: 0),
        };
        var manifest = new
        {
            creators = new[]
            {
                new { id = CreatorA, handle = "creator-a", displayName = "منشئ أ", headline = (string?)"اختبار", bio = (string?)null, verified = true },
                new { id = CreatorB, handle = "creator-b", displayName = "منشئ ب", headline = (string?)null, bio = (string?)null, verified = false },
            },
            shorts,
            series = new object[]
            {
                new { id = FeaturedSeries, ownerId = (Guid?)null, title = "مميزة", description = "d", badge = "b", topic = "tranquility", featured = true, shortIds = new[] { A2, Pending, A1 } },
                new { id = Guid.Parse("5e000000-0000-4000-a000-000000000002"), ownerId = (Guid?)CreatorA, title = "سلسلة أ", description = (string?)null, badge = (string?)null, topic = (string?)null, featured = false, shortIds = new[] { A1, A3 } },
            },
        };
        var path = Path.Combine(Root, "manifest.json");
        File.WriteAllText(path, JsonSerializer.Serialize(manifest));
        return path;
    }

    private static object Short(Guid id, Guid creator, string status, bool picked, string title, int from, int to, string topic, int ageDays, long views)
    {
        var dir = Directory.CreateDirectory(Path.Combine(MediaRoot, id.ToString()));
        File.WriteAllText(Path.Combine(dir.FullName, "master.m3u8"), "#EXTM3U\nindex.m3u8\n");
        File.WriteAllText(Path.Combine(dir.FullName, "index.m3u8"), "#EXTM3U\nseg_000.ts\n");
        File.WriteAllText(Path.Combine(dir.FullName, "seg_000.ts"), SegmentBytes);
        File.WriteAllBytes(Path.Combine(dir.FullName, "poster.jpg"), [0xFF, 0xD8, 0xFF, 0xD9]);
        return new
        {
            id,
            creatorId = creator,
            status,
            picked,
            title,
            description = (string?)null,
            fromVerseId = from,
            toVerseId = to,
            reciterName = (string?)null,
            riwayah = (string?)null,
            topic,
            durationMs = 10_000,
            width = 540,
            height = 960,
            ageDays,
            views,
            hls = $"{id}/master.m3u8",
            poster = $"{id}/poster.jpg",
        };
    }

    private static Guid Id(int n) => Guid.Parse($"00000000-0000-4000-a000-{n:D12}");
}
