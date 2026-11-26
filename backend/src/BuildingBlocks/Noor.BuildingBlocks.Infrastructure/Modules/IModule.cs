using System.Reflection;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;

namespace Noor.BuildingBlocks.Infrastructure.Modules;

/// <summary>
/// A business module of the modular monolith (ARCHITECTURE §3). Both hosts (Api and Worker) register the
/// same modules; only the Api maps endpoints (see <c>IEndpointModule</c> in BuildingBlocks.Web).
/// </summary>
public interface IModule
{
    /// <summary>Module name, also used as its SQL schema (lower case), for example <c>identity</c>.</summary>
    string Name { get; }

    /// <summary>Assemblies that contain the module's MediatR handlers and FluentValidation validators.</summary>
    IReadOnlyCollection<Assembly> HandlerAssemblies { get; }

    void AddServices(IServiceCollection services, IConfiguration configuration);
}
