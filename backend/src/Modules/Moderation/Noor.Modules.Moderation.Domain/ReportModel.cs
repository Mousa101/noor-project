using Noor.SharedKernel.Results;

namespace Noor.Modules.Moderation.Domain;

public enum ReportPriority
{
    Normal = 0,
    High = 1,
}

/// <summary>Why content is reported: the five designed reasons of screen 22 (SHORTS_MODERATION §5).</summary>
public static class ReportReasons
{
    public const string QuranTextError = "quran_text_error";
    public const string TafsirOrAttributionError = "tafsir_or_attribution_error";
    public const string CopyrightOrMisattributedRecitation = "copyright_or_misattributed_recitation";
    public const string Inappropriate = "inappropriate";
    public const string Other = "other";

    public static readonly IReadOnlyList<string> All =
        [QuranTextError, TafsirOrAttributionError, CopyrightOrMisattributedRecitation, Inappropriate, Other];

    /// <summary>An error in the Quran text is reviewed before anything else.</summary>
    public static ReportPriority PriorityOf(string reason) => reason == QuranTextError ? ReportPriority.High : ReportPriority.Normal;
}

public static class ReportTargets
{
    public const string QuranShort = "short";
}

/// <summary>Everything reported about one target until it is resolved (<c>moderation.ReportCases</c>).</summary>
public sealed class ReportCase
{
    public Guid Id { get; set; }

    public string TargetType { get; set; } = ReportTargets.QuranShort;

    public Guid TargetId { get; set; }

    public ReportPriority HighestPriority { get; set; }

    public int ReporterCount { get; set; }

    public DateTimeOffset OpenedAt { get; set; }

    /// <summary>Null while open. Resolving belongs to the admin console, which has no design yet.</summary>
    public DateTimeOffset? ResolvedAt { get; set; }
}

/// <summary>One user's report in a case (<c>moderation.Reports</c>); reporting again replaces it.</summary>
public sealed class Report
{
    public const int DetailsLength = 400;

    public const int LinkLength = 500;

    public Guid Id { get; set; }

    public Guid CaseId { get; set; }

    public Guid ReporterUserId { get; set; }

    public string Reason { get; set; } = ReportReasons.Other;

    public string? Details { get; set; }

    public string? LinkUrl { get; set; }

    /// <summary>Where in the short the reporter was, in seconds.</summary>
    public int? PositionSec { get; set; }

    public DateTimeOffset CreatedAt { get; set; }

    public DateTimeOffset UpdatedAt { get; set; }
}

public static class ModerationErrors
{
    public static readonly Error TargetNotFound = Error.NotFound("moderation.target_not_found", "The reported content does not exist or is no longer published.");
}
