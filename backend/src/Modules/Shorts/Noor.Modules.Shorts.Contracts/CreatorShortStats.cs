namespace Noor.Modules.Shorts.Contracts;

/// <summary>Counts shown on a creator's profile (screen 18): published shorts and published series.</summary>
public sealed record CreatorShortCounts(int Shorts, int Series);

/// <summary>Lets other modules check a short without seeing it (Moderation: only published shorts can be reported).</summary>
public interface IShortDirectory
{
    Task<bool> IsPublishedAsync(Guid shortId, CancellationToken cancellationToken);
}

/// <summary>The Shorts module's public surface for other modules (ADR-041). Counts only published content.</summary>
public interface ICreatorShortStats
{
    Task<CreatorShortCounts> CountsAsync(Guid creatorId, CancellationToken cancellationToken);
}
