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
using Noor.Modules.Moderation.Application;
using Noor.Modules.Moderation.Infrastructure;

namespace Noor.Modules.Moderation.Endpoints;

/// <summary>Moderation module (ADR-044): owns the <c>moderation</c> schema. This slice takes in user reports.</summary>
public sealed class ModerationModule : IEndpointModule
{
    public string Name => ModerationDb.SchemaName;

    public IReadOnlyCollection<Assembly> HandlerAssemblies { get; } =
        [Application.AssemblyReference.Assembly, Infrastructure.AssemblyReference.Assembly];

    public void AddServices(IServiceCollection services, IConfiguration configuration) =>
        services.AddModerationInfrastructure(configuration);

    public void AddEndpointServices(IServiceCollection services, IConfiguration configuration)
    {
    }

    public void MapEndpoints(IEndpointRouteBuilder endpoints) =>
        endpoints.MapGroup($"{ApiRoutes.Mobile}/reports").WithTags("Moderation")
            .MapPost("/", async (SubmitReportCommand body, ISender sender, CancellationToken ct) =>
                (await sender.Send(body, ct)).ToOk())
            .RequireRegisteredUser()
            .Produces<ReportReceiptDto>()
            .ProducesValidationProblem()
            .ProducesProblem(StatusCodes.Status404NotFound);
}
