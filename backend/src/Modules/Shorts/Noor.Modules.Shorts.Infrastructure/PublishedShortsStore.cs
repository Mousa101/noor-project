using System.Globalization;
using Microsoft.EntityFrameworkCore;
using Noor.Modules.Shorts.Application;
using Noor.Modules.Shorts.Domain;

namespace Noor.Modules.Shorts.Infrastructure;

/// <summary>The <c>PublishedShorts</c> specification (SHORTS_MODERATION §1.3): the only filter public reads start from.</summary>
internal static class PublishedShortsSpecification
{
    public static IQueryable<Short> Published(this IQueryable<Short> shorts) =>
        shorts.Where(s => s.Status == ShortStatus.Published && s.RemovedAt == null && s.PublishedRevisionId != null && s.PublishedAt != null);

    /// <summary>Feeds and lists: also without restricted shorts (D-04).</summary>
    public static IQueryable<Short> Listed(this IQueryable<Short> shorts) => shorts.Published().Where(s => !s.IsRestricted);
}

/// <summary>
/// <see cref="IPublishedShorts"/> over SQL Server. Paging is an opaque offset cursor for now; a keyset cursor can
/// replace it behind the same contract when volumes need it.
/// </summary>
internal sealed class PublishedShortsStore(ShortsDb db) : IPublishedShorts
{
    private const int RelatedReach = 20;

    public Task<PublishedShort?> FindAsync(Guid id, CancellationToken cancellationToken) =>
        Project(db.Shorts.AsNoTracking().Published().Where(s => s.Id == id)).FirstOrDefaultAsync(cancellationToken);

    public Task<Page<PublishedShort>> PicksAsync(string? cursor, int take, CancellationToken cancellationToken) =>
        PageAsync(db.Shorts.AsNoTracking().Listed().Where(s => s.PickedAt != null).OrderByDescending(s => s.PickedAt).ThenByDescending(s => s.Id), cursor, take, cancellationToken);

    public Task<Page<PublishedShort>> ByCreatorsAsync(IReadOnlyCollection<Guid> creatorIds, string? cursor, int take, CancellationToken cancellationToken) =>
        PageAsync(db.Shorts.AsNoTracking().Listed().Where(s => creatorIds.Contains(s.CreatorUserId)).OrderByDescending(s => s.PublishedAt).ThenByDescending(s => s.Id), cursor, take, cancellationToken);

    public Task<Page<PublishedShort>> ByCreatorAsync(
        Guid creatorId,
        CreatorShortsSort sort,
        (int From, int To)? verses,
        string? search,
        string? cursor,
        int take,
        CancellationToken cancellationToken)
    {
        var shorts = db.Shorts.AsNoTracking().Listed().Where(s => s.CreatorUserId == creatorId);
        if (verses is { } range || search is not null)
        {
            var revisions = db.Revisions.AsNoTracking();
            if (verses is { } v)
            {
                revisions = revisions.Where(r => r.FromVerseId <= v.To && r.ToVerseId >= v.From);
            }

            if (search is not null)
            {
                revisions = revisions.Where(r => r.Title.Contains(search));
            }

            shorts = shorts.Where(s => revisions.Any(r => r.Id == s.PublishedRevisionId));
        }

        var ordered = sort == CreatorShortsSort.Popular
            ? shorts.OrderByDescending(s => s.ViewCount).ThenByDescending(s => s.Id)
            : shorts.OrderByDescending(s => s.PublishedAt).ThenByDescending(s => s.Id);
        return PageAsync(ordered, cursor, take, cancellationToken);
    }

    public Task<int> CountByCreatorAsync(Guid creatorId, CancellationToken cancellationToken) =>
        db.Shorts.AsNoTracking().Listed().CountAsync(s => s.CreatorUserId == creatorId, cancellationToken);

    public async Task<IReadOnlyList<VerseRangeCount>> VerseRangesByCreatorAsync(Guid creatorId, CancellationToken cancellationToken)
    {
        var rows = await db.Shorts.AsNoTracking().Listed()
            .Where(s => s.CreatorUserId == creatorId)
            .Join(db.Revisions.AsNoTracking(), s => s.PublishedRevisionId, r => r.Id, (s, r) => new { r.FromVerseId, r.ToVerseId })
            .GroupBy(r => new { r.FromVerseId, r.ToVerseId })
            .Select(g => new { g.Key.FromVerseId, g.Key.ToVerseId, Count = g.Count() })
            .OrderBy(g => g.FromVerseId)
            .ThenBy(g => g.ToVerseId)
            .ToListAsync(cancellationToken);
        return rows.Select(r => new VerseRangeCount(r.FromVerseId, r.ToVerseId, r.Count)).ToList();
    }

    public async Task<IReadOnlyList<PublishedShort>> RelatedAsync(PublishedShort to, int take, CancellationToken cancellationToken)
    {
        var from = to.FromVerseId - RelatedReach;
        var until = to.ToVerseId + RelatedReach;
        var near = db.Revisions.AsNoTracking().Where(r => r.FromVerseId <= until && r.ToVerseId >= from);
        var shorts = db.Shorts.AsNoTracking().Listed()
            .Where(s => s.Id != to.Id && near.Any(r => r.Id == s.PublishedRevisionId))
            .OrderByDescending(s => s.ViewCount)
            .ThenByDescending(s => s.PublishedAt)
            .Take(take);
        return await Project(shorts).ToListAsync(cancellationToken);
    }

    public async Task<IReadOnlyList<PublishedShort>> ByIdsAsync(IReadOnlyList<Guid> ids, CancellationToken cancellationToken)
    {
        if (ids.Count == 0)
        {
            return [];
        }

        var found = (await Project(db.Shorts.AsNoTracking().Listed().Where(s => ids.Contains(s.Id))).ToListAsync(cancellationToken)).ToDictionary(s => s.Id);
        return ids.Where(found.ContainsKey).Select(id => found[id]).ToList();
    }

    public async Task<IReadOnlyDictionary<string, int>> TopicCountsAsync(CancellationToken cancellationToken)
    {
        var rows = await db.Shorts.AsNoTracking().Listed()
            .Join(db.Revisions.AsNoTracking(), s => s.PublishedRevisionId, r => r.Id, (s, r) => r.TopicCode)
            .Where(t => t != null)
            .GroupBy(t => t!)
            .Select(g => new { Code = g.Key, Count = g.Count() })
            .ToListAsync(cancellationToken);
        return rows.ToDictionary(r => r.Code, r => r.Count);
    }

    public async Task<IReadOnlyList<SeriesView>> SeriesAsync(bool? featured, string? topic, Guid? ownerId, CancellationToken cancellationToken)
    {
        var series = db.Series.AsNoTracking().Where(s => s.IsPublished);
        if (featured is { } f)
        {
            series = series.Where(s => s.IsFeatured == f);
        }

        if (topic is not null)
        {
            series = series.Where(s => s.TopicCode == topic);
        }

        if (ownerId is { } owner)
        {
            series = series.Where(s => s.OwnerUserId == owner);
        }

        var list = await series.OrderByDescending(s => s.IsFeatured).ThenByDescending(s => s.CreatedAt).ToListAsync(cancellationToken);
        return await ViewsAsync(list, cancellationToken);
    }

    public async Task<SeriesView?> SeriesByIdAsync(Guid id, CancellationToken cancellationToken)
    {
        var series = await db.Series.AsNoTracking().FirstOrDefaultAsync(s => s.Id == id && s.IsPublished, cancellationToken);
        return series is null ? null : (await ViewsAsync([series], cancellationToken))[0];
    }

    public async Task<bool> AddViewAsync(Guid id, CancellationToken cancellationToken) =>
        await db.Shorts.Published().Where(s => s.Id == id)
            .ExecuteUpdateAsync(s => s.SetProperty(x => x.ViewCount, x => x.ViewCount + 1), cancellationToken) > 0;

    /// <summary>Only the published shorts of each series count, in series order.</summary>
    private async Task<IReadOnlyList<SeriesView>> ViewsAsync(IReadOnlyList<Series> series, CancellationToken cancellationToken)
    {
        var ids = series.Select(s => s.Id).ToList();
        var items = await db.SeriesItems.AsNoTracking()
            .Where(i => ids.Contains(i.SeriesId))
            .Join(db.Shorts.AsNoTracking().Listed(), i => i.ShortId, s => s.Id, (i, s) => new { i.SeriesId, i.ShortId, i.Position, s.DurationMs })
            .ToListAsync(cancellationToken);
        return series.Select(s =>
        {
            var mine = items.Where(i => i.SeriesId == s.Id).OrderBy(i => i.Position).ToList();
            return new SeriesView(s, mine.Select(i => i.ShortId).ToList(), mine.Sum(i => i.DurationMs));
        }).ToList();
    }

    private async Task<Page<PublishedShort>> PageAsync(IQueryable<Short> ordered, string? cursor, int take, CancellationToken cancellationToken)
    {
        var skip = OffsetCursor.Parse(cursor);
        var rows = await Project(ordered.Skip(skip).Take(take + 1)).ToListAsync(cancellationToken);
        var more = rows.Count > take;
        return new Page<PublishedShort>(more ? rows.Take(take).ToList() : rows, more ? OffsetCursor.Of(skip + take) : null);
    }

    private IQueryable<PublishedShort> Project(IQueryable<Short> shorts) =>
        from s in shorts
        join r in db.Revisions on s.PublishedRevisionId equals r.Id
        select new PublishedShort(
            s.Id,
            s.CreatorUserId,
            r.Title,
            r.Description,
            r.FromVerseId,
            r.ToVerseId,
            r.ReciterName,
            r.Riwayah,
            r.TopicCode,
            s.DurationMs,
            s.Width,
            s.Height,
            s.PublishedAt!.Value,
            s.ViewCount,
            s.IsRestricted,
            s.IsTestData,
            db.Assets.Where(a => a.ShortId == s.Id && a.Kind == MediaKind.HlsMaster).Select(a => a.StorageKey).FirstOrDefault(),
            db.Assets.Where(a => a.ShortId == s.Id && a.Kind == MediaKind.Poster).Select(a => a.StorageKey).FirstOrDefault());
}

/// <summary>An opaque cursor ("o" + offset, base64url). Anything else is rejected as invalid.</summary>
internal static class OffsetCursor
{
    public static string Of(int offset) =>
        Convert.ToBase64String(System.Text.Encoding.ASCII.GetBytes("o" + offset.ToString(CultureInfo.InvariantCulture))).TrimEnd('=').Replace('+', '-').Replace('/', '_');

    public static int Parse(string? cursor)
    {
        if (string.IsNullOrEmpty(cursor))
        {
            return 0;
        }

        try
        {
            var padded = cursor.Replace('-', '+').Replace('_', '/');
            padded += new string('=', (4 - (padded.Length % 4)) % 4);
            var text = System.Text.Encoding.ASCII.GetString(Convert.FromBase64String(padded));
            if (text.Length > 1 && text[0] == 'o' && int.TryParse(text.AsSpan(1), NumberStyles.None, CultureInfo.InvariantCulture, out var offset) && offset >= 0)
            {
                return offset;
            }
        }
        catch (FormatException)
        {
        }

        throw new InvalidCursorException();
    }
}
