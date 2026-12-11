using Microsoft.Extensions.Caching.Memory;
using Noor.Modules.Shorts.Application;

namespace Noor.Modules.Shorts.Infrastructure;

/// <summary>
/// One view per viewer, short and UTC day, kept in memory (one API instance in development). A shared cache
/// replaces it when the API runs on several instances.
/// </summary>
internal sealed class MemoryViewDeduplicator(IMemoryCache cache, TimeProvider clock) : IViewDeduplicator
{
    public bool FirstToday(Guid shortId, string viewerKey)
    {
        var today = clock.GetUtcNow().UtcDateTime.Date;
        var key = $"shorts.view:{shortId:N}:{viewerKey}:{today:yyyyMMdd}";
        if (cache.TryGetValue(key, out _))
        {
            return false;
        }

        cache.Set(key, true, today.AddDays(1) - clock.GetUtcNow().UtcDateTime);
        return true;
    }
}
