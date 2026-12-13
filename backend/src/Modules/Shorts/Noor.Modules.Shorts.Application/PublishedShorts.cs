using Noor.Modules.Shorts.Domain;

namespace Noor.Modules.Shorts.Application;

/// <summary>A published short as the public sees it: the short and its published revision.</summary>
public sealed record PublishedShort(
    Guid Id,
    Guid CreatorId,
    string Title,
    string? Description,
    int FromVerseId,
    int ToVerseId,
    string? ReciterName,
    string? Riwayah,
    string? TopicCode,
    int DurationMs,
    int Width,
    int Height,
    DateTimeOffset PublishedAt,
    long ViewCount,
    bool IsRestricted,
    bool IsTestData,
    string? HlsKey,
    string? PosterKey);

public sealed record Page<T>(IReadOnlyList<T> Items, string? NextCursor);

/// <summary>Thrown by <see cref="IPublishedShorts"/> for a cursor it did not issue; handlers answer 400.</summary>
public sealed class InvalidCursorException : Exception
{
    public InvalidCursorException()
        : base("Invalid cursor")
    {
    }
}

/// <summary>Order of a creator's shorts on 18 and 19.</summary>
public enum CreatorShortsSort
{
    Newest,
    Popular,
}

/// <summary>A series with what its card shows.</summary>
public sealed record SeriesView(Series Series, IReadOnlyList<Guid> ShortIds, int DurationMs);

/// <summary>
/// Every public read of shorts (SHORTS_MODERATION §1.3, query layer): each method applies the
/// <c>PublishedShorts</c> specification (<c>Status = Published AND RemovedAt IS NULL</c>), so a public handler
/// cannot see anything else. Feeds and lists also leave out restricted shorts; a direct link still opens them.
/// </summary>
public interface IPublishedShorts
{
    Task<PublishedShort?> FindAsync(Guid id, CancellationToken cancellationToken);

    /// <summary>"مختارات نور": picked shorts, most recently picked first.</summary>
    Task<Page<PublishedShort>> PicksAsync(string? cursor, int take, CancellationToken cancellationToken);

    /// <summary>"متابعة": shorts of these creators, newest first.</summary>
    Task<Page<PublishedShort>> ByCreatorsAsync(IReadOnlyCollection<Guid> creatorIds, string? cursor, int take, CancellationToken cancellationToken);

    /// <summary>A creator's shorts (18, 19), optionally only those inside a verse range or matching a title search.</summary>
    Task<Page<PublishedShort>> ByCreatorAsync(
        Guid creatorId,
        CreatorShortsSort sort,
        (int From, int To)? verses,
        string? search,
        string? cursor,
        int take,
        CancellationToken cancellationToken);

    /// <summary>How many shorts a creator has published (not counting restricted ones).</summary>
    Task<int> CountByCreatorAsync(Guid creatorId, CancellationToken cancellationToken);

    /// <summary>The verse ranges a creator's shorts cover, with how many shorts cover each (19, shorts per surah).</summary>
    Task<IReadOnlyList<VerseRangeCount>> VerseRangesByCreatorAsync(Guid creatorId, CancellationToken cancellationToken);

    /// <summary>Shorts on overlapping or nearby verses (16 "مقاطع ذات صلة").</summary>
    Task<IReadOnlyList<PublishedShort>> RelatedAsync(PublishedShort to, int take, CancellationToken cancellationToken);

    /// <summary>The published ones among these ids, in the given order.</summary>
    Task<IReadOnlyList<PublishedShort>> ByIdsAsync(IReadOnlyList<Guid> ids, CancellationToken cancellationToken);

    /// <summary>Published shorts per topic (screen 20 chips).</summary>
    Task<IReadOnlyDictionary<string, int>> TopicCountsAsync(CancellationToken cancellationToken);

    /// <summary>Published series (only their published shorts count), optionally the featured one, a topic, or a creator's.</summary>
    Task<IReadOnlyList<SeriesView>> SeriesAsync(bool? featured, string? topic, Guid? ownerId, CancellationToken cancellationToken);

    Task<SeriesView?> SeriesByIdAsync(Guid id, CancellationToken cancellationToken);

    /// <summary>Adds one view to a published short; false when there is none.</summary>
    Task<bool> AddViewAsync(Guid id, CancellationToken cancellationToken);
}

/// <summary>Short-lived signed links to a short's media (SHORTS_MODERATION §1.3, media layer).</summary>
public interface IMediaLinks
{
    /// <summary>False when no media store is configured (e.g. production before D-01).</summary>
    bool IsConfigured { get; }

    /// <summary>A link valid for the configured lifetime (≤ 10 minutes), or null for a missing key.</summary>
    Uri? Link(string? storageKey, out DateTimeOffset expiresAt);
}

/// <summary>Counts at most one view per viewer and short per day (the view ping is public and rate-limited).</summary>
public interface IViewDeduplicator
{
    /// <summary>True the first time today for this viewer and short.</summary>
    bool FirstToday(Guid shortId, string viewerKey);
}
