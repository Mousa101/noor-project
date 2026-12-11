using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Hosting;
using Microsoft.Extensions.Options;
using Noor.BuildingBlocks.Infrastructure.Startup;
using Noor.Modules.Shorts.Domain;

namespace Noor.Modules.Shorts.Infrastructure;

/// <summary>Configuration section <c>DevSeed</c> (shared with the Creators module).</summary>
public sealed class ShortsDevSeedOptions
{
    public const string Section = "DevSeed";

    /// <summary>The <c>manifest.json</c> written by tools/shorts-dev-seed. Empty disables the import.</summary>
    public string? ShortsManifest { get; set; }
}

/// <summary>
/// Development only (ADR-041): imports the synthetic test shorts and series of tools/shorts-dev-seed, flagged
/// <c>IsTestData</c>, with the status the manifest gives (published ones, and a few unpublished ones that must stay
/// invisible). Idempotent by id. Never runs in Production.
/// </summary>
internal sealed class ShortsDevSeed(ShortsDb db, IOptions<ShortsDevSeedOptions> options, IHostEnvironment environment, TimeProvider clock) : IStartupTask
{
    private static readonly JsonSerializerOptions JsonOptions = new(JsonSerializerDefaults.Web);

    public int Order => 120;

    public async Task ExecuteAsync(CancellationToken cancellationToken)
    {
        if (environment.IsProduction() || string.IsNullOrWhiteSpace(options.Value.ShortsManifest))
        {
            return;
        }

        var path = Path.GetFullPath(options.Value.ShortsManifest, environment.ContentRootPath);
        if (!File.Exists(path))
        {
            return;
        }

        SeedManifest? manifest;
        await using (var stream = File.OpenRead(path))
        {
            manifest = await JsonSerializer.DeserializeAsync<SeedManifest>(stream, JsonOptions, cancellationToken);
        }

        var now = clock.GetUtcNow();
        var known = (await db.Shorts.Select(s => s.Id).ToListAsync(cancellationToken)).ToHashSet();
        foreach (var s in manifest?.Shorts ?? [])
        {
            if (known.Contains(s.Id))
            {
                continue;
            }

            var status = Enum.Parse<ShortStatus>(s.Status);
            var revision = new ShortRevision
            {
                Id = Guid.NewGuid(),
                ShortId = s.Id,
                FromVerseId = s.FromVerseId,
                ToVerseId = s.ToVerseId,
                Title = s.Title,
                Description = s.Description,
                ReciterName = s.ReciterName,
                Riwayah = s.Riwayah,
                TopicCode = ShortTopics.Exists(s.Topic) ? s.Topic : null,
                CreatedAt = now,
            };
            var published = status == ShortStatus.Published || status == ShortStatus.Removed;
            db.Shorts.Add(new Short
            {
                Id = s.Id,
                CreatorUserId = s.CreatorId,
                Status = status,
                PublishedRevisionId = published ? revision.Id : null,
                DurationMs = s.DurationMs,
                Width = s.Width,
                Height = s.Height,
                SubmittedAt = now.AddDays(-s.AgeDays - 1),
                PublishedAt = published ? now.AddDays(-s.AgeDays) : null,
                RemovedAt = status == ShortStatus.Removed ? now : null,
                PickedAt = s.Picked && published ? now.AddDays(-s.AgeDays) : null,
                ViewCount = s.Views,
                IsTestData = true,
            });
            db.Revisions.Add(revision);
            db.Assets.Add(new MediaAsset { Id = Guid.NewGuid(), ShortId = s.Id, Kind = MediaKind.HlsMaster, StorageKey = s.Hls, ContentType = "application/vnd.apple.mpegurl" });
            db.Assets.Add(new MediaAsset { Id = Guid.NewGuid(), ShortId = s.Id, Kind = MediaKind.Poster, StorageKey = s.Poster, ContentType = "image/jpeg" });
        }

        await db.SaveChangesAsync(cancellationToken);

        var knownSeries = (await db.Series.Select(s => s.Id).ToListAsync(cancellationToken)).ToHashSet();
        foreach (var series in manifest?.Series ?? [])
        {
            if (knownSeries.Contains(series.Id))
            {
                continue;
            }

            db.Series.Add(new Series
            {
                Id = series.Id,
                OwnerUserId = series.OwnerId,
                Title = series.Title,
                Description = series.Description,
                Badge = series.Badge,
                TopicCode = ShortTopics.Exists(series.Topic) ? series.Topic : null,
                IsFeatured = series.Featured,
                IsPublished = true,
                IsTestData = true,
                CreatedAt = now,
            });
            for (var i = 0; i < series.ShortIds.Count; i++)
            {
                db.SeriesItems.Add(new SeriesItem { SeriesId = series.Id, ShortId = series.ShortIds[i], Position = i });
            }
        }

        await db.SaveChangesAsync(cancellationToken);
    }

    private sealed record SeedManifest(List<SeedShort>? Shorts, List<SeedSeries>? Series);

    private sealed record SeedShort(
        Guid Id,
        Guid CreatorId,
        string Status,
        bool Picked,
        string Title,
        string? Description,
        int FromVerseId,
        int ToVerseId,
        string? ReciterName,
        string? Riwayah,
        string? Topic,
        int DurationMs,
        int Width,
        int Height,
        int AgeDays,
        long Views,
        string Hls,
        string Poster);

    private sealed record SeedSeries(Guid Id, Guid? OwnerId, string Title, string? Description, string? Badge, string? Topic, bool Featured, List<Guid> ShortIds);
}
