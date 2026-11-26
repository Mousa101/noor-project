using System.Text.Json;
using MediatR;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging;
using Noor.BuildingBlocks.Contracts;
using Noor.BuildingBlocks.Infrastructure.Persistence;

namespace Noor.BuildingBlocks.Infrastructure.Outbox;

/// <summary>Dispatches one module's pending outbox messages. Run by the Worker (ADR-008).</summary>
public interface IOutboxProcessor
{
    string Module { get; }

    /// <returns>The number of messages dispatched successfully.</returns>
    Task<int> ProcessAsync(int batchSize, CancellationToken cancellationToken);
}

/// <summary>
/// At-least-once delivery: a message is marked processed only after it was published. Consumers must
/// therefore be idempotent. Messages that keep failing stop being retried after <see cref="MaxAttempts"/>.
/// </summary>
public sealed partial class OutboxProcessor<TContext>(
    TContext context,
    IPublisher publisher,
    TimeProvider clock,
    ILogger<OutboxProcessor<TContext>> logger) : IOutboxProcessor
    where TContext : DbContext, IModuleDbContext
{
    public const int MaxAttempts = 10;

    public string Module => context.Schema;

    public async Task<int> ProcessAsync(int batchSize, CancellationToken cancellationToken)
    {
        var messages = await context.OutboxMessages
            .Where(m => m.ProcessedAtUtc == null && m.Attempts < MaxAttempts)
            .OrderBy(m => m.OccurredAtUtc)
            .Take(batchSize)
            .ToListAsync(cancellationToken);

        var dispatched = 0;
        foreach (var message in messages)
        {
            try
            {
                var type = System.Type.GetType(message.Type, throwOnError: true)!;
                var integrationEvent = (IIntegrationEvent)JsonSerializer.Deserialize(message.Content, type)!;
                await publisher.Publish(integrationEvent, cancellationToken);
                message.MarkProcessed(clock.GetUtcNow().UtcDateTime);
                dispatched++;
            }
#pragma warning disable CA1031 // A failing handler must not block the rest of the batch; the error is recorded and retried.
            catch (Exception ex) when (ex is not OperationCanceledException)
#pragma warning restore CA1031
            {
                message.MarkFailed(ex.ToString());
                LogDispatchFailed(logger, ex, message.Id, message.Type, Module);
            }
        }

        if (messages.Count > 0)
        {
            await context.SaveChangesAsync(cancellationToken);
        }

        return dispatched;
    }

    [LoggerMessage(Level = LogLevel.Error, Message = "Failed to dispatch outbox message {MessageId} ({MessageType}) in module {Module}")]
    private static partial void LogDispatchFailed(ILogger logger, Exception exception, Guid messageId, string messageType, string module);
}
