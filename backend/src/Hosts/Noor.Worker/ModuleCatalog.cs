using Noor.BuildingBlocks.Infrastructure.Modules;
using Noor.Modules.Creators.Endpoints;
using Noor.Modules.Identity.Endpoints;
using Noor.Modules.Moderation.Endpoints;
using Noor.Modules.Shorts.Endpoints;
using Noor.Modules.Tafsir.Endpoints;

namespace Noor.Worker;

/// <summary>
/// Modules hosted by the Worker. Must list the same modules as <c>Noor.Api.ModuleCatalog</c>
/// (enforced by an architecture test) so that outbox events from every module are dispatched.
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
