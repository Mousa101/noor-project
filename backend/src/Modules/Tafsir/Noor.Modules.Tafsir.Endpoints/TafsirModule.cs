using System.Reflection;
using MediatR;
using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Routing;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Noor.BuildingBlocks.Web.Http;
using Noor.BuildingBlocks.Web.Modules;
using Noor.Modules.Tafsir.Application;
using Noor.Modules.Tafsir.Infrastructure;

namespace Noor.Modules.Tafsir.Endpoints;

/// <summary>Tafsir module (ADR-038): owns the <c>tafsir</c> schema. Reference content, read by guests and users alike.</summary>
public sealed class TafsirModule : IEndpointModule
{
    public string Name => TafsirDb.SchemaName;

    public IReadOnlyCollection<Assembly> HandlerAssemblies { get; } =
        [Application.AssemblyReference.Assembly, Infrastructure.AssemblyReference.Assembly];

    public void AddServices(IServiceCollection services, IConfiguration configuration) =>
        services.AddTafsirInfrastructure(configuration);

    public void AddEndpointServices(IServiceCollection services, IConfiguration configuration)
    {
    }

    public void MapEndpoints(IEndpointRouteBuilder endpoints) => TafsirEndpoints.Map(endpoints);
}

/// <summary><c>/api/v1/tafsir</c>: public, no sign-in (guests read tafsir). Cached: the content changes only by import.</summary>
internal static class TafsirEndpoints
{
    private const string CacheControl = "public, max-age=3600";

    public static void Map(IEndpointRouteBuilder endpoints)
    {
        var tafsir = endpoints.MapGroup($"{ApiRoutes.Mobile}/tafsir").WithTags("Tafsir");

        tafsir.MapGet("/sources", async (HttpContext http, ISender sender, CancellationToken ct) =>
            {
                http.Response.Headers.CacheControl = "public, max-age=300";
                return (await sender.Send(new GetTafsirSourcesQuery(), ct)).ToOk();
            })
            .Produces<IReadOnlyList<TafsirBookDto>>();

        tafsir.MapGet("/{sourceId}/verses/{verseId:int}", async (string sourceId, int verseId, HttpContext http, ISender sender, CancellationToken ct) =>
            {
                var result = await sender.Send(new GetTafsirForVerseQuery(sourceId, verseId), ct);
                if (result.IsSuccess)
                {
                    http.Response.Headers.CacheControl = CacheControl;
                }

                return result.ToOk();
            })
            .Produces<TafsirEntryDto>()
            .ProducesValidationProblem()
            .ProducesProblem(StatusCodes.Status404NotFound);
    }
}
