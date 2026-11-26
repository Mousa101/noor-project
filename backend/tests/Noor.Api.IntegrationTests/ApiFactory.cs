using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc.Testing;

namespace Noor.Api.IntegrationTests;

/// <summary>
/// Single API instance shared by all integration tests (Serilog's bootstrap logger can only be frozen once
/// per process). Runs in the "Testing" environment without a database unless one is configured.
/// </summary>
public sealed class ApiFactory : WebApplicationFactory<Program>
{
    protected override void ConfigureWebHost(IWebHostBuilder builder) => builder.UseEnvironment("Testing");
}

[CollectionDefinition(Name)]
public sealed class ApiTestGroup : ICollectionFixture<ApiFactory>
{
    public const string Name = "api";
}
