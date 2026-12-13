using Noor.BuildingBlocks.Application.Abstractions;
using Noor.BuildingBlocks.Application.Messaging;
using Noor.Modules.Creators.Contracts;
using Noor.Modules.Shorts.Contracts;
using Noor.Modules.Shorts.Domain;
using Noor.SharedKernel.Results;

namespace Noor.Modules.Shorts.Application;

public sealed record ShortCreatorDto(Guid Id, string Handle, string DisplayName, string? Headline, bool IsVerified, bool IsFollowing);

/// <summary>A short as feeds, lists and the details screen show it.</summary>
public sealed record ShortDto(
    Guid Id,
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
    Uri? PosterUrl,
    ShortCreatorDto? Creator,
    bool IsTestData);

public sealed record ShortPageDto(IReadOnlyList<ShortDto> Items, string? NextCursor);

public sealed record PlaybackDto(Uri HlsUrl, Uri? PosterUrl, DateTimeOffset ExpiresAt);

public sealed record TopicDto(string Code, string NameArabic, int Count);

public sealed record SeriesDto(
    Guid Id,
    string Title,
    string? Description,
    string? Badge,
    string? TopicCode,
    bool IsFeatured,
    bool IsEditorial,
    int ShortCount,
    int DurationMs,
    Uri? CoverUrl,
    bool IsTestData);

public sealed record SeriesDetailDto(SeriesDto Series, IReadOnlyList<ShortDto> Shorts);

/// <summary><c>GET /api/v1/shorts/feed?tab=picks|following&amp;cursor=</c> (17). "following" needs a registered user.</summary>
public sealed record GetShortsFeedQuery(string Tab, string? Cursor) : IQuery<ShortPageDto>;

/// <summary><c>GET /api/v1/shorts/{id}</c> (16).</summary>
public sealed record GetShortQuery(Guid Id) : IQuery<ShortDto>;

/// <summary>
/// <c>GET /api/v1/shorts/lookup?ids=&amp;ids=</c> (21): the published ones among these ids, in their order. The rest are
/// left out, so a saved short that was removed simply does not come back.
/// </summary>
public sealed record LookupShortsQuery(IReadOnlyList<Guid> Ids) : IQuery<IReadOnlyList<ShortDto>>
{
    public const int MaxIds = 50;
}

/// <summary><c>GET /api/v1/shorts/{id}/playback</c>: signed HLS and poster links.</summary>
public sealed record GetShortPlaybackQuery(Guid Id) : IQuery<PlaybackDto>;

/// <summary><c>GET /api/v1/shorts/{id}/related</c> (16).</summary>
public sealed record GetRelatedShortsQuery(Guid Id) : IQuery<IReadOnlyList<ShortDto>>;

/// <summary><c>POST /api/v1/shorts/{id}/views</c>: at most one view per viewer and day.</summary>
public sealed record RecordShortViewCommand(Guid Id, string ViewerKey) : ICommand;

/// <summary><c>GET /api/v1/shorts/topics</c> (20 chips).</summary>
public sealed record GetShortTopicsQuery : IQuery<IReadOnlyList<TopicDto>>;

/// <summary><c>GET /api/v1/series?featured=&amp;topic=</c> (20).</summary>
public sealed record GetSeriesListQuery(bool? Featured, string? Topic) : IQuery<IReadOnlyList<SeriesDto>>;

/// <summary><c>GET /api/v1/series/{id}</c>: a series with its shorts in order.</summary>
public sealed record GetSeriesQuery(Guid Id) : IQuery<SeriesDetailDto>;

/// <summary><c>GET /api/v1/creators/{id}/shorts?sort=&amp;fromVerse=&amp;toVerse=&amp;q=&amp;cursor=</c> (18, 19).</summary>
public sealed record GetCreatorShortsQuery(Guid CreatorId, string? Sort, int? FromVerse, int? ToVerse, string? Search, string? Cursor) : IQuery<ShortPageDto>;

/// <summary>How many shorts cover exactly this verse range.</summary>
public sealed record VerseRangeCount(int FromVerseId, int ToVerseId, int Count);

/// <summary>
/// <c>GET /api/v1/creators/{id}/shorts/verses</c> (19). The app turns ranges into surahs with its own Quran data: the
/// backend holds no surah table (ADR-041).
/// </summary>
public sealed record GetCreatorVerseRangesQuery(Guid CreatorId) : IQuery<IReadOnlyList<VerseRangeCount>>;

/// <summary><c>GET /api/v1/creators/{id}/series</c> (18).</summary>
public sealed record GetCreatorSeriesQuery(Guid CreatorId) : IQuery<IReadOnlyList<SeriesDto>>;

/// <summary>Builds <see cref="ShortDto"/>s: creator cards (with follow state for the caller) and signed posters.</summary>
public sealed class ShortCards(ICreatorDirectory creators, IMediaLinks media, ICurrentUser user)
{
    public async Task<IReadOnlyList<ShortDto>> ToDtosAsync(IReadOnlyList<PublishedShort> shorts, CancellationToken cancellationToken)
    {
        var ids = shorts.Select(s => s.CreatorId).Distinct().ToList();
        var profiles = await creators.FindAsync(ids, cancellationToken);
        var following = user.UserId is { } me
            ? await creators.FollowingAmongAsync(me, ids, cancellationToken)
            : new HashSet<Guid>();
        return shorts.Select(s =>
        {
            var creator = profiles.GetValueOrDefault(s.CreatorId);
            return new ShortDto(
                s.Id,
                s.Title,
                s.Description,
                s.FromVerseId,
                s.ToVerseId,
                s.ReciterName,
                s.Riwayah,
                s.TopicCode,
                s.DurationMs,
                s.Width,
                s.Height,
                s.PublishedAt,
                s.ViewCount,
                media.Link(s.PosterKey, out _),
                creator is null ? null : new ShortCreatorDto(creator.Id, creator.Handle, creator.DisplayName, creator.Headline, creator.IsVerified, following.Contains(creator.Id)),
                s.IsTestData);
        }).ToList();
    }

    public async Task<ShortPageDto> ToPageAsync(Page<PublishedShort> page, CancellationToken cancellationToken) =>
        new(await ToDtosAsync(page.Items, cancellationToken), page.NextCursor);

    public SeriesDto ToSeries(SeriesView view, PublishedShort? first) => new(
        view.Series.Id,
        view.Series.Title,
        view.Series.Description,
        view.Series.Badge,
        view.Series.TopicCode,
        view.Series.IsFeatured,
        view.Series.OwnerUserId is null,
        view.ShortIds.Count,
        view.DurationMs,
        media.Link(first?.PosterKey, out _),
        view.Series.IsTestData);
}

internal static class Paging
{
    public const int FeedPage = 10;
    public const int ListPage = 20;
    public const int Related = 12;
}

internal sealed class GetShortsFeedHandler(IPublishedShorts shorts, ICreatorDirectory creators, ICurrentUser user, ShortCards cards)
    : IQueryHandler<GetShortsFeedQuery, ShortPageDto>
{
    public async Task<Result<ShortPageDto>> Handle(GetShortsFeedQuery request, CancellationToken cancellationToken)
    {
        try
        {
            return await FeedAsync(request, cancellationToken);
        }
        catch (InvalidCursorException)
        {
            return ShortsErrors.InvalidCursor;
        }
    }

    private async Task<Result<ShortPageDto>> FeedAsync(GetShortsFeedQuery request, CancellationToken cancellationToken)
    {
        switch (request.Tab)
        {
            case "picks":
                return await cards.ToPageAsync(await shorts.PicksAsync(request.Cursor, Paging.FeedPage, cancellationToken), cancellationToken);
            case "following":
                if (user.UserId is not { } me)
                {
                    return ShortsErrors.SignInForFollowing;
                }

                var followed = await creators.FollowedCreatorIdsAsync(me, cancellationToken);
                if (followed.Count == 0)
                {
                    return new ShortPageDto([], null);
                }

                return await cards.ToPageAsync(await shorts.ByCreatorsAsync(followed, request.Cursor, Paging.FeedPage, cancellationToken), cancellationToken);
            default:
                return ShortsErrors.InvalidQuery;
        }
    }
}

internal sealed class GetShortHandler(IPublishedShorts shorts, ShortCards cards) : IQueryHandler<GetShortQuery, ShortDto>
{
    public async Task<Result<ShortDto>> Handle(GetShortQuery request, CancellationToken cancellationToken)
    {
        var found = await shorts.FindAsync(request.Id, cancellationToken);
        return found is null ? ShortsErrors.NotFound : (await cards.ToDtosAsync([found], cancellationToken))[0];
    }
}

internal sealed class LookupShortsHandler(IPublishedShorts shorts, ShortCards cards) : IQueryHandler<LookupShortsQuery, IReadOnlyList<ShortDto>>
{
    public async Task<Result<IReadOnlyList<ShortDto>>> Handle(LookupShortsQuery request, CancellationToken cancellationToken)
    {
        if (request.Ids.Count is 0 or > LookupShortsQuery.MaxIds)
        {
            return ShortsErrors.InvalidQuery;
        }

        var found = await shorts.ByIdsAsync(request.Ids.Distinct().ToList(), cancellationToken);
        return Result.Success(await cards.ToDtosAsync(found, cancellationToken));
    }
}

internal sealed class GetShortPlaybackHandler(IPublishedShorts shorts, IMediaLinks media) : IQueryHandler<GetShortPlaybackQuery, PlaybackDto>
{
    public async Task<Result<PlaybackDto>> Handle(GetShortPlaybackQuery request, CancellationToken cancellationToken)
    {
        var found = await shorts.FindAsync(request.Id, cancellationToken);
        if (found is null)
        {
            return ShortsErrors.NotFound;
        }

        var expiresAt = default(DateTimeOffset);
        var hls = media.IsConfigured ? media.Link(found.HlsKey, out expiresAt) : null;
        if (hls is null)
        {
            return ShortsErrors.MediaUnavailable;
        }

        return new PlaybackDto(hls, media.Link(found.PosterKey, out _), expiresAt);
    }
}

internal sealed class GetRelatedShortsHandler(IPublishedShorts shorts, ShortCards cards) : IQueryHandler<GetRelatedShortsQuery, IReadOnlyList<ShortDto>>
{
    public async Task<Result<IReadOnlyList<ShortDto>>> Handle(GetRelatedShortsQuery request, CancellationToken cancellationToken)
    {
        var found = await shorts.FindAsync(request.Id, cancellationToken);
        if (found is null)
        {
            return ShortsErrors.NotFound;
        }

        var related = await shorts.RelatedAsync(found, Paging.Related, cancellationToken);
        return Result.Success(await cards.ToDtosAsync(related, cancellationToken));
    }
}

internal sealed class RecordShortViewHandler(IPublishedShorts shorts, IViewDeduplicator views) : ICommandHandler<RecordShortViewCommand>
{
    public async Task<Result> Handle(RecordShortViewCommand request, CancellationToken cancellationToken)
    {
        if (await shorts.FindAsync(request.Id, cancellationToken) is null)
        {
            return ShortsErrors.NotFound;
        }

        if (views.FirstToday(request.Id, request.ViewerKey))
        {
            await shorts.AddViewAsync(request.Id, cancellationToken);
        }

        return Result.Success();
    }
}

internal sealed class GetShortTopicsHandler(IPublishedShorts shorts) : IQueryHandler<GetShortTopicsQuery, IReadOnlyList<TopicDto>>
{
    public async Task<Result<IReadOnlyList<TopicDto>>> Handle(GetShortTopicsQuery request, CancellationToken cancellationToken)
    {
        var counts = await shorts.TopicCountsAsync(cancellationToken);
        IReadOnlyList<TopicDto> topics = ShortTopics.All.Select(t => new TopicDto(t.Code, t.NameArabic, counts.GetValueOrDefault(t.Code))).ToList();
        return Result.Success(topics);
    }
}

internal sealed class GetSeriesListHandler(IPublishedShorts shorts, ShortCards cards) : IQueryHandler<GetSeriesListQuery, IReadOnlyList<SeriesDto>>
{
    public async Task<Result<IReadOnlyList<SeriesDto>>> Handle(GetSeriesListQuery request, CancellationToken cancellationToken)
    {
        if (request.Topic is not null && !ShortTopics.Exists(request.Topic))
        {
            return ShortsErrors.InvalidQuery;
        }

        var views = await shorts.SeriesAsync(request.Featured, request.Topic, null, cancellationToken);
        return Result.Success(await SeriesCards.BuildAsync(views, shorts, cards, cancellationToken));
    }
}

internal sealed class GetCreatorSeriesHandler(IPublishedShorts shorts, ShortCards cards) : IQueryHandler<GetCreatorSeriesQuery, IReadOnlyList<SeriesDto>>
{
    public async Task<Result<IReadOnlyList<SeriesDto>>> Handle(GetCreatorSeriesQuery request, CancellationToken cancellationToken)
    {
        var views = await shorts.SeriesAsync(null, null, request.CreatorId, cancellationToken);
        return Result.Success(await SeriesCards.BuildAsync(views, shorts, cards, cancellationToken));
    }
}

internal sealed class GetSeriesHandler(IPublishedShorts shorts, ShortCards cards) : IQueryHandler<GetSeriesQuery, SeriesDetailDto>
{
    public async Task<Result<SeriesDetailDto>> Handle(GetSeriesQuery request, CancellationToken cancellationToken)
    {
        var view = await shorts.SeriesByIdAsync(request.Id, cancellationToken);
        if (view is null)
        {
            return ShortsErrors.SeriesNotFound;
        }

        var items = await shorts.ByIdsAsync(view.ShortIds, cancellationToken);
        return new SeriesDetailDto(cards.ToSeries(view, items.Count > 0 ? items[0] : null), await cards.ToDtosAsync(items, cancellationToken));
    }
}

internal sealed class GetCreatorShortsHandler(IPublishedShorts shorts, ShortCards cards) : IQueryHandler<GetCreatorShortsQuery, ShortPageDto>
{
    public async Task<Result<ShortPageDto>> Handle(GetCreatorShortsQuery request, CancellationToken cancellationToken)
    {
        CreatorShortsSort? sort = request.Sort switch
        {
            null or "newest" => CreatorShortsSort.Newest,
            "popular" => CreatorShortsSort.Popular,
            _ => null,
        };
        var hasRange = request.FromVerse is not null || request.ToVerse is not null;
        if (sort is null || (hasRange && (request.FromVerse is not { } f || request.ToVerse is not { } t || f < 1 || t < f || t > ShortsErrors.VerseCount)))
        {
            return ShortsErrors.InvalidQuery;
        }

        try
        {
            var page = await shorts.ByCreatorAsync(
                request.CreatorId,
                sort.Value,
                hasRange ? (request.FromVerse!.Value, request.ToVerse!.Value) : null,
                string.IsNullOrWhiteSpace(request.Search) ? null : request.Search.Trim(),
                request.Cursor,
                Paging.ListPage,
                cancellationToken);
            return await cards.ToPageAsync(page, cancellationToken);
        }
        catch (InvalidCursorException)
        {
            return ShortsErrors.InvalidCursor;
        }
    }
}

internal sealed class GetCreatorVerseRangesHandler(IPublishedShorts shorts) : IQueryHandler<GetCreatorVerseRangesQuery, IReadOnlyList<VerseRangeCount>>
{
    public async Task<Result<IReadOnlyList<VerseRangeCount>>> Handle(GetCreatorVerseRangesQuery request, CancellationToken cancellationToken) =>
        Result.Success(await shorts.VerseRangesByCreatorAsync(request.CreatorId, cancellationToken));
}

internal static class SeriesCards
{
    public static async Task<IReadOnlyList<SeriesDto>> BuildAsync(IReadOnlyList<SeriesView> views, IPublishedShorts shorts, ShortCards cards, CancellationToken cancellationToken)
    {
        var firstIds = views.Where(v => v.ShortIds.Count > 0).Select(v => v.ShortIds[0]).Distinct().ToList();
        var firsts = (await shorts.ByIdsAsync(firstIds, cancellationToken)).ToDictionary(s => s.Id);
        return views.Select(v => cards.ToSeries(v, v.ShortIds.Count > 0 ? firsts.GetValueOrDefault(v.ShortIds[0]) : null)).ToList();
    }
}

/// <summary><see cref="ICreatorShortStats"/> for the Creators module.</summary>
public sealed class CreatorShortStats(IPublishedShorts shorts) : ICreatorShortStats
{
    public async Task<CreatorShortCounts> CountsAsync(Guid creatorId, CancellationToken cancellationToken)
    {
        var count = await shorts.CountByCreatorAsync(creatorId, cancellationToken);
        var series = await shorts.SeriesAsync(null, null, creatorId, cancellationToken);
        return new CreatorShortCounts(count, series.Count);
    }
}

/// <summary><see cref="IShortDirectory"/> for the Moderation module.</summary>
public sealed class ShortDirectory(IPublishedShorts shorts) : IShortDirectory
{
    public async Task<bool> IsPublishedAsync(Guid shortId, CancellationToken cancellationToken) =>
        await shorts.FindAsync(shortId, cancellationToken) is not null;
}
