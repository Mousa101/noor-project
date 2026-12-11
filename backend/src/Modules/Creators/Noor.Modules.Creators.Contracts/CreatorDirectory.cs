namespace Noor.Modules.Creators.Contracts;

/// <summary>What other modules may know about a creator (e.g. the Shorts module, for creator cards).</summary>
public sealed record CreatorSummary(Guid Id, string Handle, string DisplayName, string? Headline, bool IsVerified);

/// <summary>The Creators module's public surface for other modules (ADR-041). Read-only.</summary>
public interface ICreatorDirectory
{
    /// <summary>Profiles of the given creators; unknown ids are left out.</summary>
    Task<IReadOnlyDictionary<Guid, CreatorSummary>> FindAsync(IReadOnlyCollection<Guid> creatorIds, CancellationToken cancellationToken);

    /// <summary>Creators the user follows (the "متابعة" feed).</summary>
    Task<IReadOnlyList<Guid>> FollowedCreatorIdsAsync(Guid userId, CancellationToken cancellationToken);

    /// <summary>Which of these creators the user follows.</summary>
    Task<IReadOnlySet<Guid>> FollowingAmongAsync(Guid userId, IReadOnlyCollection<Guid> creatorIds, CancellationToken cancellationToken);
}
