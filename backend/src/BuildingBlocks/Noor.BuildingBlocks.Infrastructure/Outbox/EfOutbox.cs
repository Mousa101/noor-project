using Microsoft.EntityFrameworkCore;
using Noor.BuildingBlocks.Application.Abstractions;
using Noor.BuildingBlocks.Contracts;
using Noor.BuildingBlocks.Infrastructure.Persistence;

namespace Noor.BuildingBlocks.Infrastructure.Outbox;

/// <summary>
/// Outbox backed by a module's DbContext. Modules expose it to their Application layer under a
/// module-specific interface so that events always land in the publishing module's schema.
/// </summary>
public class EfOutbox<TContext>(TContext context) : IOutbox
    where TContext : DbContext, IModuleDbContext
{
    public void Add(IIntegrationEvent integrationEvent) =>
        context.OutboxMessages.Add(OutboxMessage.From(integrationEvent));
}
