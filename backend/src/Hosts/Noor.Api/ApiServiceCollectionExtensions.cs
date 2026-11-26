using System.Threading.RateLimiting;
using Microsoft.AspNetCore.Diagnostics.HealthChecks;
using Microsoft.Extensions.Diagnostics.HealthChecks;
using Noor.BuildingBlocks.Infrastructure.Persistence;
using Noor.BuildingBlocks.Web.Health;
using Noor.BuildingBlocks.Web.Http;
using Noor.BuildingBlocks.Web.Modules;
using Noor.BuildingBlocks.Web.Security;
using OpenTelemetry.Metrics;
using OpenTelemetry.Resources;
using OpenTelemetry.Trace;

namespace Noor.Api;

/// <summary>Cross-cutting HTTP concerns of the API host (ARCHITECTURE §5).</summary>
internal static class ApiServiceCollectionExtensions
{
    public const string MobileDocument = "mobile";
    public const string AdminDocument = "admin";

    private const string ReadyTag = "ready";

    public static IServiceCollection AddNoorApi(this IServiceCollection services, IConfiguration configuration, IHostEnvironment environment)
    {
        services.AddProblemDetails(options => options.CustomizeProblemDetails = context =>
            context.ProblemDetails.Extensions.TryAdd("traceId", context.HttpContext.TraceIdentifier));
        services.AddExceptionHandler<GlobalExceptionHandler>();

        services.AddOpenApi(MobileDocument, options =>
            options.ShouldInclude = d => d.RelativePath?.StartsWith(ApiRoutes.Mobile.TrimStart('/'), StringComparison.Ordinal) == true);
        services.AddOpenApi(AdminDocument, options =>
            options.ShouldInclude = d => d.RelativePath?.StartsWith(ApiRoutes.Admin.TrimStart('/'), StringComparison.Ordinal) == true);

        services.AddAuthorization();
        services.AddNoorRateLimiting(configuration);
        services.AddNoorHealthChecks(configuration);
        services.AddNoorTelemetry(configuration, environment);

        return services;
    }

    public static WebApplication MapNoorApi(this WebApplication app)
    {
        app.MapHealthChecks("/health/live", new HealthCheckOptions { Predicate = _ => false });
        app.MapHealthChecks("/health/ready", new HealthCheckOptions { Predicate = check => check.Tags.Contains(ReadyTag) });

        if (!app.Environment.IsProduction())
        {
            app.MapOpenApi();
        }

        return app;
    }

    private static void AddNoorRateLimiting(this IServiceCollection services, IConfiguration configuration)
    {
        var authPermitLimit = configuration.GetValue("RateLimiting:AuthPermitLimit", 10);
        services.AddRateLimiter(options =>
        {
            options.RejectionStatusCode = StatusCodes.Status429TooManyRequests;
            options.OnRejected = async (context, cancellationToken) =>
            {
                if (context.Lease.TryGetMetadata(MetadataName.RetryAfter, out var retryAfter))
                {
                    context.HttpContext.Response.Headers.RetryAfter = ((int)retryAfter.TotalSeconds).ToString(System.Globalization.CultureInfo.InvariantCulture);
                }

                var problem = new Noor.SharedKernel.Results.Error(
                    "rate_limited",
                    "Too many requests. Please retry later.",
                    Noor.SharedKernel.Results.ErrorType.TooManyRequests).ToProblem();
                await problem.ExecuteAsync(context.HttpContext);
            };

            // Generous global ceiling per client IP; tighter policies are attached to sensitive endpoints.
            options.GlobalLimiter = PartitionedRateLimiter.Create<HttpContext, string>(context =>
                RateLimitPartition.GetFixedWindowLimiter(
                    ClientKey(context),
                    _ => new FixedWindowRateLimiterOptions { PermitLimit = 300, Window = TimeSpan.FromMinutes(1) }));

            options.AddPolicy(NoorRateLimits.Auth, context =>
                RateLimitPartition.GetFixedWindowLimiter(
                    ClientKey(context),
                    _ => new FixedWindowRateLimiterOptions { PermitLimit = authPermitLimit, Window = TimeSpan.FromMinutes(1) }));
        });
    }

    private static string ClientKey(HttpContext context) =>
        context.Connection.RemoteIpAddress?.ToString() ?? "unknown";

    private static void AddNoorHealthChecks(this IServiceCollection services, IConfiguration configuration)
    {
        var checks = services.AddHealthChecks();
        var connectionString = configuration.GetConnectionString(PersistenceServiceCollectionExtensions.ConnectionStringName);
        if (!string.IsNullOrWhiteSpace(connectionString))
        {
            checks.AddCheck("sqlserver", new SqlServerHealthCheck(connectionString), HealthStatus.Unhealthy, [ReadyTag]);
        }
    }

    private static void AddNoorTelemetry(this IServiceCollection services, IConfiguration configuration, IHostEnvironment environment)
    {
        var otlpEndpoint = configuration["OTEL_EXPORTER_OTLP_ENDPOINT"];

        services.AddOpenTelemetry()
            .ConfigureResource(resource => resource.AddService("noor-api", serviceInstanceId: Environment.MachineName)
                .AddAttributes([new("deployment.environment", environment.EnvironmentName)]))
            .WithTracing(tracing =>
            {
                tracing.AddAspNetCoreInstrumentation(o => o.Filter = ctx => !ctx.Request.Path.StartsWithSegments("/health", StringComparison.Ordinal))
                    .AddHttpClientInstrumentation();
                if (!string.IsNullOrWhiteSpace(otlpEndpoint))
                {
                    tracing.AddOtlpExporter();
                }
            })
            .WithMetrics(metrics =>
            {
                metrics.AddAspNetCoreInstrumentation().AddHttpClientInstrumentation();
                if (!string.IsNullOrWhiteSpace(otlpEndpoint))
                {
                    metrics.AddOtlpExporter();
                }
            });
    }
}
