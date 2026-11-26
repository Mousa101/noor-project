using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Noor.BuildingBlocks.Infrastructure.Outbox;
using Noor.BuildingBlocks.Web;
using Shouldly;

namespace Noor.ArchitectureTests;

/// <summary>
/// The Worker runs every module's <c>AddServices</c> without HTTP infrastructure. Building its container with
/// full validation catches modules that register HTTP-only services in the shared part (e.g. auth policies).
/// </summary>
public sealed class HostCompositionTests
{
    [Fact]
    public void Worker_service_registrations_are_valid_without_http()
    {
        var configuration = new ConfigurationBuilder()
            .AddInMemoryCollection(new Dictionary<string, string?>
            {
                ["ConnectionStrings:Noor"] = "Server=(localdb)\\MSSQLLocalDB;Database=NoorCompositionCheck;Trusted_Connection=True",
            })
            .Build();

        var services = new ServiceCollection()
            .AddLogging()
            .AddSingleton<IConfiguration>(configuration)
            .AddSingleton<Microsoft.Extensions.Hosting.IHostEnvironment>(new TestHostEnvironment());
        services.AddNoorModules(configuration, Worker.ModuleCatalog.All);

        using var provider = services.BuildServiceProvider(new ServiceProviderOptions { ValidateOnBuild = true, ValidateScopes = true });
        using var scope = provider.CreateScope();

        scope.ServiceProvider.GetServices<IOutboxProcessor>().Count().ShouldBe(Worker.ModuleCatalog.All.Count);
    }

    private sealed class TestHostEnvironment : Microsoft.Extensions.Hosting.IHostEnvironment
    {
        public string EnvironmentName { get; set; } = "Testing";

        public string ApplicationName { get; set; } = "Noor.Worker";

        public string ContentRootPath { get; set; } = AppContext.BaseDirectory;

        public Microsoft.Extensions.FileProviders.IFileProvider ContentRootFileProvider { get; set; } =
            new Microsoft.Extensions.FileProviders.NullFileProvider();
    }
}
