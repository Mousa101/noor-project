using Hangfire;
using Noor.BuildingBlocks.Infrastructure.Outbox;

namespace Noor.Worker.Jobs;

public static class JobQueues
{
    public const string Default = "default";
    public const string Outbox = "outbox";

    /// <summary>Video validation and transcoding (Phase 5). Isolated so long media jobs never delay the outbox.</summary>
    public const string Media = "media";
}

/// <summary>Dispatches pending integration events of every module (ARCHITECTURE §2).</summary>
public sealed partial class OutboxDispatchJob(IEnumerable<IOutboxProcessor> processors, ILogger<OutboxDispatchJob> logger)
{
    public const string RecurringJobId = "outbox-dispatch";
    private const int BatchSize = 100;

    [Queue(JobQueues.Outbox)]
    [DisableConcurrentExecution(timeoutInSeconds: 60)]
    [AutomaticRetry(Attempts = 0)]
    public async Task RunAsync(CancellationToken cancellationToken)
    {
        foreach (var processor in processors)
        {
            var dispatched = await processor.ProcessAsync(BatchSize, cancellationToken);
            if (dispatched > 0)
            {
                LogDispatched(logger, dispatched, processor.Module);
            }
        }
    }

    [LoggerMessage(Level = LogLevel.Information, Message = "Dispatched {Count} outbox messages for module {Module}")]
    private static partial void LogDispatched(ILogger logger, int count, string module);
}

/// <summary>Registers recurring jobs at startup (idempotent: Hangfire upserts by job id).</summary>
internal sealed class RecurringJobRegistrar(IRecurringJobManager recurringJobs) : IHostedService
{
    public Task StartAsync(CancellationToken cancellationToken)
    {
        // Every 15 seconds. Cron granularity in Hangfire supports seconds via a 6-field expression.
        recurringJobs.AddOrUpdate<OutboxDispatchJob>(
            OutboxDispatchJob.RecurringJobId,
            JobQueues.Outbox,
            job => job.RunAsync(CancellationToken.None),
            "*/15 * * * * *");
        return Task.CompletedTask;
    }

    public Task StopAsync(CancellationToken cancellationToken) => Task.CompletedTask;
}
