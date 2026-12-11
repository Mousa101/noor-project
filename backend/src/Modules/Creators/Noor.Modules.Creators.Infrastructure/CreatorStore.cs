using Microsoft.EntityFrameworkCore;
using Noor.Modules.Creators.Application;
using Noor.Modules.Creators.Contracts;
using Noor.Modules.Creators.Domain;

namespace Noor.Modules.Creators.Infrastructure;

internal sealed class CreatorStore(CreatorsDb db) : ICreatorStore
{
    public Task<CreatorProfile?> FindAsync(Guid creatorId, CancellationToken cancellationToken) =>
        db.Profiles.AsNoTracking().FirstOrDefaultAsync(p => p.UserId == creatorId, cancellationToken);

    public Task<Follow?> FollowOfAsync(Guid followerId, Guid creatorId, CancellationToken cancellationToken) =>
        db.Follows.AsNoTracking().FirstOrDefaultAsync(f => f.FollowerUserId == followerId && f.CreatorUserId == creatorId, cancellationToken);

    public Task<bool> AddFollowAsync(Follow follow, CancellationToken cancellationToken) =>
        // The retrying execution strategy (connection resiliency) needs user transactions wrapped in it.
        db.Database.CreateExecutionStrategy().ExecuteAsync(async ct =>
        {
            db.ChangeTracker.Clear();
            await using var transaction = await db.Database.BeginTransactionAsync(ct);
            var exists = await db.Follows.AnyAsync(f => f.FollowerUserId == follow.FollowerUserId && f.CreatorUserId == follow.CreatorUserId, ct);
            if (exists)
            {
                return false;
            }

            db.Follows.Add(follow);
            try
            {
                await db.SaveChangesAsync(ct);
            }
            catch (DbUpdateException)
            {
                // A concurrent request followed first: same outcome.
                return false;
            }

            await db.Profiles.Where(p => p.UserId == follow.CreatorUserId)
                .ExecuteUpdateAsync(u => u.SetProperty(p => p.FollowerCount, p => p.FollowerCount + 1), ct);
            await transaction.CommitAsync(ct);
            return true;
        }, cancellationToken);

    public Task<bool> RemoveFollowAsync(Guid followerId, Guid creatorId, CancellationToken cancellationToken) =>
        db.Database.CreateExecutionStrategy().ExecuteAsync(async ct =>
        {
            await using var transaction = await db.Database.BeginTransactionAsync(ct);
            var removed = await db.Follows.Where(f => f.FollowerUserId == followerId && f.CreatorUserId == creatorId).ExecuteDeleteAsync(ct);
            if (removed > 0)
            {
                await db.Profiles.Where(p => p.UserId == creatorId && p.FollowerCount > 0)
                    .ExecuteUpdateAsync(u => u.SetProperty(p => p.FollowerCount, p => p.FollowerCount - 1), ct);
            }

            await transaction.CommitAsync(ct);
            return removed > 0;
        }, cancellationToken);

    public Task SetNotifyAsync(Guid followerId, Guid creatorId, bool notify, CancellationToken cancellationToken) =>
        db.Follows.Where(f => f.FollowerUserId == followerId && f.CreatorUserId == creatorId)
            .ExecuteUpdateAsync(s => s.SetProperty(f => f.NotifyOnPublish, notify), cancellationToken);

    public async Task<IReadOnlyList<(CreatorProfile Creator, Follow Follow)>> FollowingAsync(Guid followerId, CancellationToken cancellationToken)
    {
        var rows = await db.Follows.AsNoTracking()
            .Where(f => f.FollowerUserId == followerId)
            .Join(db.Profiles.AsNoTracking(), f => f.CreatorUserId, p => p.UserId, (f, p) => new { f, p })
            .OrderByDescending(x => x.f.CreatedAt)
            .ToListAsync(cancellationToken);
        return rows.Select(x => (x.p, x.f)).ToList();
    }
}

/// <summary><see cref="ICreatorDirectory"/> for other modules.</summary>
internal sealed class CreatorDirectory(CreatorsDb db) : ICreatorDirectory
{
    public async Task<IReadOnlyDictionary<Guid, CreatorSummary>> FindAsync(IReadOnlyCollection<Guid> creatorIds, CancellationToken cancellationToken)
    {
        if (creatorIds.Count == 0)
        {
            return new Dictionary<Guid, CreatorSummary>();
        }

        return await db.Profiles.AsNoTracking()
            .Where(p => creatorIds.Contains(p.UserId))
            .Select(p => new CreatorSummary(p.UserId, p.Handle, p.DisplayName, p.Headline, p.IsVerified))
            .ToDictionaryAsync(c => c.Id, cancellationToken);
    }

    public async Task<IReadOnlyList<Guid>> FollowedCreatorIdsAsync(Guid userId, CancellationToken cancellationToken) =>
        await db.Follows.AsNoTracking().Where(f => f.FollowerUserId == userId).Select(f => f.CreatorUserId).ToListAsync(cancellationToken);

    public async Task<IReadOnlySet<Guid>> FollowingAmongAsync(Guid userId, IReadOnlyCollection<Guid> creatorIds, CancellationToken cancellationToken)
    {
        if (creatorIds.Count == 0)
        {
            return new HashSet<Guid>();
        }

        var ids = await db.Follows.AsNoTracking()
            .Where(f => f.FollowerUserId == userId && creatorIds.Contains(f.CreatorUserId))
            .Select(f => f.CreatorUserId)
            .ToListAsync(cancellationToken);
        return ids.ToHashSet();
    }
}
