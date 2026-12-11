using System.Diagnostics.CodeAnalysis;
using Noor.SharedKernel.Results;

namespace Noor.Modules.Shorts.Domain;

/// <summary>SHORTS_MODERATION §2. Only <see cref="Published"/> is ever public.</summary>
public enum ShortStatus
{
    AwaitingUpload,
    Processing,
    ProcessingFailed,
    PendingReview,
    Approved,
    Published,
    Rejected,
    Removed,
    Withdrawn,
    Abandoned,
}

/// <summary>A Quran short (DATABASE_DESIGN §3 <c>shorts.Shorts</c>). Media lives in object storage, never here.</summary>
[SuppressMessage("Naming", "CA1720:Identifier contains type name", Justification = "'Short' is the domain term (a Quran short), not the integer type.")]
public sealed class Short
{
    public Guid Id { get; set; }

    /// <summary>The creator: a user of the Identity module and a profile in the Creators module.</summary>
    public Guid CreatorUserId { get; set; }

    public ShortStatus Status { get; set; }

    /// <summary>Hidden from feeds while a report case is open (D-04), still reachable by direct link.</summary>
    public bool IsRestricted { get; set; }

    /// <summary>The revision the public sees (title, verse range…).</summary>
    public Guid? PublishedRevisionId { get; set; }

    public int DurationMs { get; set; }

    public int Width { get; set; }

    public int Height { get; set; }

    public DateTimeOffset SubmittedAt { get; set; }

    public DateTimeOffset? PublishedAt { get; set; }

    public DateTimeOffset? RemovedAt { get; set; }

    /// <summary>"مختارات نور": chosen by a moderator for the picks feed (D-23).</summary>
    public DateTimeOffset? PickedAt { get; set; }

    public long ViewCount { get; set; }

    /// <summary>Development test data from tools/shorts-dev-seed (ADR-041).</summary>
    public bool IsTestData { get; set; }
}

/// <summary>
/// The creator-supplied metadata of a short. Editing a published short creates a new revision that is reviewed
/// before it replaces the published one (SHORTS_MODERATION §2).
/// </summary>
public sealed class ShortRevision
{
    public Guid Id { get; set; }

    public Guid ShortId { get; set; }

    /// <summary>The verses recited (VerseId 1–6236). Their text always comes from the Quran data, never from the creator.</summary>
    public int FromVerseId { get; set; }

    public int ToVerseId { get; set; }

    public string Title { get; set; } = "";

    public string? Description { get; set; }

    /// <summary>Attribution of the recitation (name of the reciter).</summary>
    public string? ReciterName { get; set; }

    public string? Riwayah { get; set; }

    public string? TopicCode { get; set; }

    public DateTimeOffset CreatedAt { get; set; }
}

public enum MediaKind
{
    HlsMaster,
    Poster,
}

/// <summary>A stored file of a short (<c>shorts.MediaAssets</c>): only its storage key, never its bytes.</summary>
public sealed class MediaAsset
{
    public Guid Id { get; set; }

    public Guid ShortId { get; set; }

    public MediaKind Kind { get; set; }

    /// <summary>Relative to the media store, always under the short's own folder: <c>{shortId}/…</c>.</summary>
    public string StorageKey { get; set; } = "";

    public string ContentType { get; set; } = "";
}

/// <summary>An editorial (D-23) or creator series of shorts (<c>shorts.Series</c>).</summary>
public sealed class Series
{
    public Guid Id { get; set; }

    /// <summary>Null for editorial series ("مختارات المشرفين").</summary>
    public Guid? OwnerUserId { get; set; }

    public string Title { get; set; } = "";

    public string? Description { get; set; }

    /// <summary>The short line on the card ("موثقة ومعتمدة").</summary>
    public string? Badge { get; set; }

    public string? TopicCode { get; set; }

    /// <summary>"مختارات المشرفين لهذا الأسبوع": the hero card on screen 20.</summary>
    public bool IsFeatured { get; set; }

    public bool IsPublished { get; set; }

    public bool IsTestData { get; set; }

    public DateTimeOffset CreatedAt { get; set; }
}

public sealed class SeriesItem
{
    public Guid SeriesId { get; set; }

    public Guid ShortId { get; set; }

    public int Position { get; set; }
}

/// <summary>The topic chips on screen 20 (design copy). Codes are stable; names are the design's.</summary>
public static class ShortTopics
{
    public static readonly IReadOnlyList<(string Code, string NameArabic)> All =
    [
        ("tranquility", "السكينة والراحة"),
        ("stories", "القصص والعِبر"),
        ("healing", "أدعية واستشفاء"),
        ("rulings", "تدبر الأحكام"),
    ];

    public static bool Exists(string? code) => code is not null && All.Any(t => t.Code == code);
}

public static class ShortsErrors
{
    public const int VerseCount = 6236;

    public static readonly Error NotFound = Error.NotFound("shorts.not_found", "This short does not exist or is not published.");

    public static readonly Error SeriesNotFound = Error.NotFound("shorts.series_not_found", "This series does not exist.");

    public static readonly Error MediaUnavailable = Error.NotFound("shorts.media_unavailable", "This short's media is not available.");

    public static readonly Error SignInForFollowing = Error.Unauthorized("shorts.following_requires_sign_in", "The following feed needs a registered account.");

    public static readonly Error InvalidCursor = Error.Validation(new Dictionary<string, string[]>
    {
        ["cursor"] = ["The cursor is not valid."],
    });

    public static readonly Error InvalidQuery = Error.Validation(new Dictionary<string, string[]>
    {
        ["query"] = ["Unknown tab, sort or surah."],
    });
}
