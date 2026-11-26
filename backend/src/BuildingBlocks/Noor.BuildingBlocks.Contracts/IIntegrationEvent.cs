using MediatR;

namespace Noor.BuildingBlocks.Contracts;

/// <summary>
/// An event published by one module for other modules. Integration events are written to the
/// publishing module's outbox in the same transaction as the state change and dispatched by the Worker.
/// They live in a module's <c>Contracts</c> project and must stay backwards compatible.
/// </summary>
public interface IIntegrationEvent : INotification
{
    Guid EventId { get; }

    DateTimeOffset OccurredAt { get; }
}

/// <summary>Convenience base record for integration events.</summary>
public abstract record IntegrationEvent : IIntegrationEvent
{
    public Guid EventId { get; init; } = Guid.CreateVersion7();

    public DateTimeOffset OccurredAt { get; init; } = DateTimeOffset.UtcNow;
}
