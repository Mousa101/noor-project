using Hangfire;
using Hangfire.SqlServer;
using Noor.BuildingBlocks.Infrastructure.Persistence;
using Noor.BuildingBlocks.Web;
using Noor.Worker;
using Noor.Worker.Jobs;
using Serilog;

Log.Logger = new LoggerConfiguration()
    .WriteTo.Console(formatProvider: System.Globalization.CultureInfo.InvariantCulture)
    .CreateBootstrapLogger();

try
{
    var builder = Host.CreateApplicationBuilder(args);
    var modules = ModuleCatalog.All;

    builder.Services.AddSerilog((services, logger) => logger
        .ReadFrom.Configuration(builder.Configuration)
        .ReadFrom.Services(services)
        .Enrich.FromLogContext());

    builder.Services.AddNoorModules(builder.Configuration, modules);

    var connectionString = builder.Configuration.GetConnectionString(PersistenceServiceCollectionExtensions.ConnectionStringName)
        ?? throw new InvalidOperationException("Connection string 'Noor' is not configured.");

    // Hangfire on SQL Server, in its own schema of the shared database (ADR-008).
    builder.Services.AddHangfire(configuration => configuration
        .SetDataCompatibilityLevel(CompatibilityLevel.Version_180)
        .UseSimpleAssemblyNameTypeSerializer()
        .UseRecommendedSerializerSettings()
        .UseSqlServerStorage(connectionString, new SqlServerStorageOptions
        {
            SchemaName = "hangfire",
            PrepareSchemaIfNecessary = true,
            QueuePollInterval = TimeSpan.FromSeconds(5),
        }));

    builder.Services.AddHangfireServer(options =>
    {
        options.ServerName = $"noor-worker:{Environment.MachineName}";
        options.Queues = [JobQueues.Default, JobQueues.Outbox, JobQueues.Media];
    });

    builder.Services.AddScoped<OutboxDispatchJob>();
    builder.Services.AddHostedService<RecurringJobRegistrar>();

    await builder.Build().RunAsync();
}
catch (Exception ex) when (ex is not HostAbortedException)
{
    Log.Fatal(ex, "Noor.Worker terminated unexpectedly");
    throw;
}
finally
{
    await Log.CloseAndFlushAsync();
}
