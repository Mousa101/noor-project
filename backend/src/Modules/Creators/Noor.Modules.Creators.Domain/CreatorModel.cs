using Noor.SharedKernel.Results;

namespace Noor.Modules.Creators.Domain;

/// <summary>A creator's public profile (DATABASE_DESIGN §3 <c>creators.CreatorProfiles</c>), keyed by the user id.</summary>
public sealed class CreatorProfile
{
    public Guid UserId { get; set; }

    /// <summary>Unique, lower-case, used in share links.</summary>
    public string Handle { get; set; } = "";

    public string DisplayName { get; set; } = "";

    /// <summary>The credential line under the name (screen 18).</summary>
    public string? Headline { get; set; }

    public string? Bio { get; set; }

    public bool IsVerified { get; set; }

    public DateTimeOffset? VerifiedAt { get; set; }

    public int FollowerCount { get; set; }

    /// <summary>Development test data from tools/shorts-dev-seed (ADR-041); never real people.</summary>
    public bool IsTestData { get; set; }

    public DateTimeOffset CreatedAt { get; set; }
}

/// <summary>A registered user following a creator (<c>creators.Follows</c>).</summary>
public sealed class Follow
{
    public Guid FollowerUserId { get; set; }

    public Guid CreatorUserId { get; set; }

    /// <summary>The bell on screen 18: notify when this creator publishes.</summary>
    public bool NotifyOnPublish { get; set; }

    public DateTimeOffset CreatedAt { get; set; }
}

public static class CreatorErrors
{
    public static readonly Error NotFound = Error.NotFound("creators.not_found", "This creator does not exist.");

    public static readonly Error CannotFollowSelf = Error.Conflict("creators.follow_self", "You cannot follow yourself.");

    public static readonly Error NotFollowing = Error.NotFound("creators.not_following", "You do not follow this creator.");
}
