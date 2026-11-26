using Noor.BuildingBlocks.Contracts;

namespace Noor.BuildingBlocks.Application.Abstractions;

/// <summary>
/// Stages an integration event in the current module's outbox. The event is persisted when the module's
/// unit of work saves, in the same transaction as the state change, and is dispatched later by the Worker.
/// </summary>
public interface IOutbox
{
    void Add(IIntegrationEvent integrationEvent);
}
