using System.Reflection;
using MediatR;
using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Routing;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Hosting;
using Noor.BuildingBlocks.Application.Abstractions;
using Noor.BuildingBlocks.Web.Http;
using Noor.BuildingBlocks.Web.Modules;
using Noor.Modules.Shorts.Application;
using Noor.Modules.Shorts.Domain;
using Noor.Modules.Shorts.Infrastructure;
using Noor.SharedKernel.Results;

namespace Noor.Modules.Shorts.Endpoints;

/// <summary>Shorts module (ADR-041): owns the <c>shorts</c> schema. This slice is the public, viewing side.</summary>
public sealed class ShortsModule : IEndpointModule
{
    public string Name => ShortsDb.SchemaName;

    public IReadOnlyCollection<Assembly> HandlerAssemblies { get; } =
        [Application.AssemblyReference.Assembly, Infrastructure.AssemblyReference.Assembly];

    public void AddServices(IServiceCollection services, IConfiguration configuration) =>
        services.AddShortsInfrastructure(configuration);

    public void AddEndpointServices(IServiceCollection services, IConfiguration configuration)
    {
    }

    public void MapEndpoints(IEndpointRouteBuilder endpoints) => ShortsEndpoints.Map(endpoints);
}

/// <summary>
/// <c>/api/v1/shorts</c>, <c>/api/v1/series</c>, <c>/api/v1/creators/{id}/shorts|series</c> (API_CONTRACTS "Shorts
/// (consumption)"). Public: guests watch published shorts; only the "following" feed needs an account. Responses
/// carry signed links, so none is cached.
/// </summary>
internal static class ShortsEndpoints
{
    private const string NoStore = "no-store";

    public static void Map(IEndpointRouteBuilder endpoints)
    {
        var shorts = endpoints.MapGroup($"{ApiRoutes.Mobile}/shorts").WithTags("Shorts");

        shorts.MapGet("/feed", async (string? tab, string? cursor, HttpContext http, ISender sender, CancellationToken ct) =>
                NoCache(http, (await sender.Send(new GetShortsFeedQuery(tab ?? "picks", cursor), ct)).ToOk()))
            .Produces<ShortPageDto>()
            .ProducesValidationProblem()
            .ProducesProblem(StatusCodes.Status401Unauthorized);

        shorts.MapGet("/lookup", async (Guid[] ids, HttpContext http, ISender sender, CancellationToken ct) =>
                NoCache(http, (await sender.Send(new LookupShortsQuery(ids), ct)).ToOk()))
            .Produces<IReadOnlyList<ShortDto>>()
            .ProducesValidationProblem();

        shorts.MapGet("/topics", async (ISender sender, CancellationToken ct) =>
                (await sender.Send(new GetShortTopicsQuery(), ct)).ToOk())
            .Produces<IReadOnlyList<TopicDto>>();

        shorts.MapGet("/{id:guid}", async (Guid id, HttpContext http, ISender sender, CancellationToken ct) =>
                NoCache(http, (await sender.Send(new GetShortQuery(id), ct)).ToOk()))
            .Produces<ShortDto>()
            .ProducesProblem(StatusCodes.Status404NotFound);

        shorts.MapGet("/{id:guid}/playback", async (Guid id, HttpContext http, ISender sender, CancellationToken ct) =>
                NoCache(http, (await sender.Send(new GetShortPlaybackQuery(id), ct)).ToOk()))
            .Produces<PlaybackDto>()
            .ProducesProblem(StatusCodes.Status404NotFound);

        shorts.MapGet("/{id:guid}/related", async (Guid id, HttpContext http, ISender sender, CancellationToken ct) =>
                NoCache(http, (await sender.Send(new GetRelatedShortsQuery(id), ct)).ToOk()))
            .Produces<IReadOnlyList<ShortDto>>()
            .ProducesProblem(StatusCodes.Status404NotFound);

        shorts.MapPost("/{id:guid}/views", async (Guid id, HttpContext http, ICurrentUser user, ISender sender, CancellationToken ct) =>
                (await sender.Send(new RecordShortViewCommand(id, ViewerKey(http, user)), ct)).ToNoContent())
            .Produces(StatusCodes.Status204NoContent)
            .ProducesProblem(StatusCodes.Status404NotFound);

        var series = endpoints.MapGroup($"{ApiRoutes.Mobile}/series").WithTags("Shorts");

        series.MapGet("/", async (bool? featured, string? topic, HttpContext http, ISender sender, CancellationToken ct) =>
                NoCache(http, (await sender.Send(new GetSeriesListQuery(featured, topic), ct)).ToOk()))
            .Produces<IReadOnlyList<SeriesDto>>()
            .ProducesValidationProblem();

        series.MapGet("/{id:guid}", async (Guid id, HttpContext http, ISender sender, CancellationToken ct) =>
                NoCache(http, (await sender.Send(new GetSeriesQuery(id), ct)).ToOk()))
            .Produces<SeriesDetailDto>()
            .ProducesProblem(StatusCodes.Status404NotFound);

        var creators = endpoints.MapGroup($"{ApiRoutes.Mobile}/creators").WithTags("Creators");

        creators.MapGet("/{id:guid}/shorts", async (Guid id, string? sort, int? fromVerse, int? toVerse, string? q, string? cursor, HttpContext http, ISender sender, CancellationToken ct) =>
                NoCache(http, (await sender.Send(new GetCreatorShortsQuery(id, sort, fromVerse, toVerse, q, cursor), ct)).ToOk()))
            .Produces<ShortPageDto>()
            .ProducesValidationProblem();

        creators.MapGet("/{id:guid}/shorts/verses", async (Guid id, ISender sender, CancellationToken ct) =>
                (await sender.Send(new GetCreatorVerseRangesQuery(id), ct)).ToOk())
            .Produces<IReadOnlyList<VerseRangeCount>>();

        creators.MapGet("/{id:guid}/series", async (Guid id, HttpContext http, ISender sender, CancellationToken ct) =>
                NoCache(http, (await sender.Send(new GetCreatorSeriesQuery(id), ct)).ToOk()))
            .Produces<IReadOnlyList<SeriesDto>>();

        MapLocalMedia(endpoints);
    }

    /// <summary>The development media store's signed links (ADR-041). Never mapped in Production (D-01).</summary>
    private static void MapLocalMedia(IEndpointRouteBuilder endpoints)
    {
        if (endpoints.ServiceProvider.GetRequiredService<IHostEnvironment>().IsProduction())
        {
            return;
        }

        endpoints.MapGet($"{LocalMediaStore.RoutePrefix}/{{expires:long}}/{{signature}}/{{**path}}", (long expires, string signature, string path, HttpContext http, LocalMediaStore store) =>
            {
                var file = store.Resolve(expires, signature, path);
                if (file is null)
                {
                    return ShortsErrors.MediaUnavailable.ToProblem();
                }

                http.Response.Headers.CacheControl = "private, max-age=300";
                return Results.File(file, LocalMediaStore.ContentTypeOf(file), enableRangeProcessing: true);
            })
            .AllowAnonymous()
            .ExcludeFromDescription();
    }

    /// <summary>Who a view is counted for: the account, else the app install (rate limiting and telemetry only, CLAUDE.md rule 3), else the address.</summary>
    private static string ViewerKey(HttpContext http, ICurrentUser user)
    {
        if (user.UserId is { } id)
        {
            return "u:" + id.ToString("N");
        }

        var install = http.Request.Headers["X-Install-Id"].ToString();
        if (install.Length is > 0 and <= 64)
        {
            return "i:" + install;
        }

        return "a:" + (http.Connection.RemoteIpAddress?.ToString() ?? "unknown");
    }

    private static IResult NoCache(HttpContext http, IResult result)
    {
        http.Response.Headers.CacheControl = NoStore;
        return result;
    }
}
