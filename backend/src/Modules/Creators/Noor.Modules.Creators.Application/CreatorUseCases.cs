using Noor.BuildingBlocks.Application.Abstractions;
using Noor.BuildingBlocks.Application.Messaging;
using Noor.Modules.Creators.Domain;
using Noor.Modules.Shorts.Contracts;
using Noor.SharedKernel.Results;

namespace Noor.Modules.Creators.Application;

/// <summary>Profiles and follows, implemented by Infrastructure.</summary>
public interface ICreatorStore
{
    Task<CreatorProfile?> FindAsync(Guid creatorId, CancellationToken cancellationToken);

    Task<Follow?> FollowOfAsync(Guid followerId, Guid creatorId, CancellationToken cancellationToken);

    /// <summary>Adds the follow and bumps the creator's follower count; false when it already existed.</summary>
    Task<bool> AddFollowAsync(Follow follow, CancellationToken cancellationToken);

    /// <summary>Removes the follow and lowers the follower count; false when there was none.</summary>
    Task<bool> RemoveFollowAsync(Guid followerId, Guid creatorId, CancellationToken cancellationToken);

    Task SetNotifyAsync(Guid followerId, Guid creatorId, bool notify, CancellationToken cancellationToken);

    /// <summary>The creators a user follows, most recent first.</summary>
    Task<IReadOnlyList<(CreatorProfile Creator, Follow Follow)>> FollowingAsync(Guid followerId, CancellationToken cancellationToken);
}

public sealed record CreatorProfileDto(
    Guid Id,
    string Handle,
    string DisplayName,
    string? Headline,
    string? Bio,
    bool IsVerified,
    int FollowerCount,
    int ShortCount,
    int SeriesCount,
    bool IsFollowing,
    bool NotifyOnPublish,
    bool IsTestData);

public sealed record FollowStateDto(Guid CreatorId, bool IsFollowing, bool NotifyOnPublish, int FollowerCount);

public sealed record FollowedCreatorDto(Guid Id, string Handle, string DisplayName, string? Headline, bool IsVerified, bool NotifyOnPublish, DateTimeOffset FollowedAt);

/// <summary><c>GET /api/v1/creators/{id}</c> (screen 18). Guests see it too; follow state only for registered users.</summary>
public sealed record GetCreatorProfileQuery(Guid CreatorId) : IQuery<CreatorProfileDto>;

/// <summary><c>POST /api/v1/creators/{id}/follow</c>. Idempotent.</summary>
public sealed record FollowCreatorCommand(Guid CreatorId) : ICommand<FollowStateDto>;

/// <summary><c>DELETE /api/v1/creators/{id}/follow</c>. Idempotent.</summary>
public sealed record UnfollowCreatorCommand(Guid CreatorId) : ICommand<FollowStateDto>;

/// <summary><c>PUT /api/v1/creators/{id}/notifications</c>: the bell on screen 18.</summary>
public sealed record SetCreatorNotificationsCommand(Guid CreatorId, bool NotifyOnPublish) : ICommand<FollowStateDto>;

/// <summary><c>GET /api/v1/me/following</c>.</summary>
public sealed record GetMyFollowingQuery : IQuery<IReadOnlyList<FollowedCreatorDto>>;

internal sealed class GetCreatorProfileHandler(ICreatorStore store, ICreatorShortStats stats, ICurrentUser user)
    : IQueryHandler<GetCreatorProfileQuery, CreatorProfileDto>
{
    public async Task<Result<CreatorProfileDto>> Handle(GetCreatorProfileQuery request, CancellationToken cancellationToken)
    {
        var creator = await store.FindAsync(request.CreatorId, cancellationToken);
        if (creator is null)
        {
            return CreatorErrors.NotFound;
        }

        var counts = await stats.CountsAsync(creator.UserId, cancellationToken);
        var follow = user.UserId is { } me ? await store.FollowOfAsync(me, creator.UserId, cancellationToken) : null;
        return new CreatorProfileDto(
            creator.UserId,
            creator.Handle,
            creator.DisplayName,
            creator.Headline,
            creator.Bio,
            creator.IsVerified,
            creator.FollowerCount,
            counts.Shorts,
            counts.Series,
            follow is not null,
            follow?.NotifyOnPublish ?? false,
            creator.IsTestData);
    }
}

internal sealed class FollowCreatorHandler(ICreatorStore store, ICurrentUser user, TimeProvider clock)
    : ICommandHandler<FollowCreatorCommand, FollowStateDto>
{
    public async Task<Result<FollowStateDto>> Handle(FollowCreatorCommand request, CancellationToken cancellationToken)
    {
        var me = user.UserId!.Value;
        if (me == request.CreatorId)
        {
            return CreatorErrors.CannotFollowSelf;
        }

        if (await store.FindAsync(request.CreatorId, cancellationToken) is null)
        {
            return CreatorErrors.NotFound;
        }

        await store.AddFollowAsync(
            new Follow { FollowerUserId = me, CreatorUserId = request.CreatorId, NotifyOnPublish = false, CreatedAt = clock.GetUtcNow() },
            cancellationToken);
        return await CreatorState.OfAsync(store, me, request.CreatorId, cancellationToken);
    }
}

internal sealed class UnfollowCreatorHandler(ICreatorStore store, ICurrentUser user)
    : ICommandHandler<UnfollowCreatorCommand, FollowStateDto>
{
    public async Task<Result<FollowStateDto>> Handle(UnfollowCreatorCommand request, CancellationToken cancellationToken)
    {
        var me = user.UserId!.Value;
        if (await store.FindAsync(request.CreatorId, cancellationToken) is null)
        {
            return CreatorErrors.NotFound;
        }

        await store.RemoveFollowAsync(me, request.CreatorId, cancellationToken);
        return await CreatorState.OfAsync(store, me, request.CreatorId, cancellationToken);
    }
}

internal sealed class SetCreatorNotificationsHandler(ICreatorStore store, ICurrentUser user)
    : ICommandHandler<SetCreatorNotificationsCommand, FollowStateDto>
{
    public async Task<Result<FollowStateDto>> Handle(SetCreatorNotificationsCommand request, CancellationToken cancellationToken)
    {
        var me = user.UserId!.Value;
        if (await store.FindAsync(request.CreatorId, cancellationToken) is null)
        {
            return CreatorErrors.NotFound;
        }

        if (await store.FollowOfAsync(me, request.CreatorId, cancellationToken) is null)
        {
            return CreatorErrors.NotFollowing;
        }

        await store.SetNotifyAsync(me, request.CreatorId, request.NotifyOnPublish, cancellationToken);
        return await CreatorState.OfAsync(store, me, request.CreatorId, cancellationToken);
    }
}

internal sealed class GetMyFollowingHandler(ICreatorStore store, ICurrentUser user)
    : IQueryHandler<GetMyFollowingQuery, IReadOnlyList<FollowedCreatorDto>>
{
    public async Task<Result<IReadOnlyList<FollowedCreatorDto>>> Handle(GetMyFollowingQuery request, CancellationToken cancellationToken)
    {
        var rows = await store.FollowingAsync(user.UserId!.Value, cancellationToken);
        return rows
            .Select(r => new FollowedCreatorDto(r.Creator.UserId, r.Creator.Handle, r.Creator.DisplayName, r.Creator.Headline, r.Creator.IsVerified, r.Follow.NotifyOnPublish, r.Follow.CreatedAt))
            .ToList();
    }
}

internal static class CreatorState
{
    public static async Task<FollowStateDto> OfAsync(ICreatorStore store, Guid me, Guid creatorId, CancellationToken cancellationToken)
    {
        var creator = await store.FindAsync(creatorId, cancellationToken);
        var follow = await store.FollowOfAsync(me, creatorId, cancellationToken);
        return new FollowStateDto(creatorId, follow is not null, follow?.NotifyOnPublish ?? false, creator?.FollowerCount ?? 0);
    }
}
