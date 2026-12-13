using Noor.BuildingBlocks.Infrastructure.Modules;
using Noor.Modules.Creators.Endpoints;
using Noor.Modules.Identity.Endpoints;
using Noor.Modules.Moderation.Endpoints;
using Noor.Modules.Shorts.Endpoints;
using Noor.Modules.Tafsir.Endpoints;

namespace Noor.Api;

/// <summary>
/// Every business module hosted by the API, in registration order. The Worker hosts the same list
/// (an architecture test keeps the two in sync).
/// </summary>
public static class ModuleCatalog
{
    public static IReadOnlyList<IModule> All { get; } =
    [
        new IdentityModule(),
        new TafsirModule(),
        new CreatorsModule(),
        new ShortsModule(),
        new ModerationModule(),
    ];
}
