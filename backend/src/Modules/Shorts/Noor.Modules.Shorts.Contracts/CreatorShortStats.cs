namespace Noor.Modules.Shorts.Contracts;

/// <summary>Counts shown on a creator's profile (screen 18): published shorts and published series.</summary>
public sealed record CreatorShortCounts(int Shorts, int Series);

/// <summary>The Shorts module's public surface for other modules (ADR-041). Counts only published content.</summary>
public interface ICreatorShortStats
{
    Task<CreatorShortCounts> CountsAsync(Guid creatorId, CancellationToken cancellationToken);
}
