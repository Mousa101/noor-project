using Noor.Api;
using Noor.BuildingBlocks.Web;
using Serilog;

Log.Logger = new LoggerConfiguration()
    .WriteTo.Console(formatProvider: System.Globalization.CultureInfo.InvariantCulture)
    .CreateBootstrapLogger();

try
{
    var builder = WebApplication.CreateBuilder(args);
    var modules = ModuleCatalog.All;

    builder.Services.AddSerilog((services, logger) => logger
        .ReadFrom.Configuration(builder.Configuration)
        .ReadFrom.Services(services)
        .Enrich.FromLogContext());

    builder.Services
        .AddNoorApi(builder.Configuration, builder.Environment)
        .AddNoorModules(builder.Configuration, modules)
        .AddNoorEndpointModules(builder.Configuration, modules);

    var app = builder.Build();

    await app.Services.RunNoorStartupTasksAsync(app.Configuration, app.Lifetime.ApplicationStopping);

    app.UseNoorCorrelationId();
    app.UseSerilogRequestLogging();
    app.UseExceptionHandler();
    app.UseStatusCodePages();

    if (!app.Environment.IsDevelopment())
    {
        app.UseHsts();
    }

    app.UseAuthentication();
    app.UseRateLimiter();
    app.UseAuthorization();

    app.MapNoorApi();
    app.MapRecitationModel();
    app.MapNoorModules(modules);

    await app.RunAsync();
}
catch (Exception ex) when (ex is not HostAbortedException)
{
    Log.Fatal(ex, "Noor.Api terminated unexpectedly");
    throw;
}
finally
{
    await Log.CloseAndFlushAsync();
}

/// <summary>Entry point; public so integration tests can use <c>WebApplicationFactory&lt;Program&gt;</c>.</summary>
public partial class Program;
