using System.Reflection;
using MediatR;
using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Routing;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Noor.BuildingBlocks.Web.Http;
using Noor.BuildingBlocks.Web.Modules;
using Noor.BuildingBlocks.Web.Security;
using Noor.Modules.Creators.Application;
using Noor.Modules.Creators.Infrastructure;

namespace Noor.Modules.Creators.Endpoints;

/// <summary>Creators module (ADR-041): owns the <c>creators</c> schema: creator profiles and follows.</summary>
public sealed class CreatorsModule : IEndpointModule
{
    public string Name => CreatorsDb.SchemaName;

    public IReadOnlyCollection<Assembly> HandlerAssemblies { get; } =
        [Application.AssemblyReference.Assembly, Infrastructure.AssemblyReference.Assembly];

    public void AddServices(IServiceCollection services, IConfiguration configuration) =>
        services.AddCreatorsInfrastructure(configuration);

    public void AddEndpointServices(IServiceCollection services, IConfiguration configuration)
    {
    }

    public void MapEndpoints(IEndpointRouteBuilder endpoints) => CreatorsEndpoints.Map(endpoints);
}

/// <summary>Request body of <c>PUT /creators/{id}/notifications</c>.</summary>
public sealed record CreatorNotificationsRequest(bool NotifyOnPublish);

/// <summary>
/// <c>/api/v1/creators</c>: profiles are public (guests see them); following needs a registered user
/// (API_CONTRACTS "Shorts (consumption)").
/// </summary>
internal static class CreatorsEndpoints
{
    public static void Map(IEndpointRouteBuilder endpoints)
    {
        var creators = endpoints.MapGroup($"{ApiRoutes.Mobile}/creators").WithTags("Creators");

        creators.MapGet("/{id:guid}", async (Guid id, ISender sender, CancellationToken ct) =>
                (await sender.Send(new GetCreatorProfileQuery(id), ct)).ToOk())
            .Produces<CreatorProfileDto>()
            .ProducesProblem(StatusCodes.Status404NotFound);

        creators.MapPost("/{id:guid}/follow", async (Guid id, ISender sender, CancellationToken ct) =>
                (await sender.Send(new FollowCreatorCommand(id), ct)).ToOk())
            .RequireRegisteredUser()
            .Produces<FollowStateDto>()
            .ProducesProblem(StatusCodes.Status404NotFound)
            .ProducesProblem(StatusCodes.Status409Conflict);

        creators.MapDelete("/{id:guid}/follow", async (Guid id, ISender sender, CancellationToken ct) =>
                (await sender.Send(new UnfollowCreatorCommand(id), ct)).ToOk())
            .RequireRegisteredUser()
            .Produces<FollowStateDto>()
            .ProducesProblem(StatusCodes.Status404NotFound);

        creators.MapPut("/{id:guid}/notifications", async (Guid id, CreatorNotificationsRequest body, ISender sender, CancellationToken ct) =>
                (await sender.Send(new SetCreatorNotificationsCommand(id, body.NotifyOnPublish), ct)).ToOk())
            .RequireRegisteredUser()
            .Produces<FollowStateDto>()
            .ProducesProblem(StatusCodes.Status404NotFound);

        endpoints.MapGroup($"{ApiRoutes.Mobile}/me").WithTags("Creators")
            .MapGet("/following", async (ISender sender, CancellationToken ct) =>
                (await sender.Send(new GetMyFollowingQuery(), ct)).ToOk())
            .RequireRegisteredUser()
            .Produces<IReadOnlyList<FollowedCreatorDto>>();
    }
}
