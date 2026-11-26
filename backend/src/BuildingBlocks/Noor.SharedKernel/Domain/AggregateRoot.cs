namespace Noor.SharedKernel.Domain;

/// <summary>
/// Consistency boundary. Only aggregate roots are loaded and saved through repositories or DbSets;
/// child entities change only through the root.
/// </summary>
public abstract class AggregateRoot<TId> : Entity<TId>
    where TId : notnull
{
    protected AggregateRoot(TId id)
        : base(id)
    {
    }

    protected AggregateRoot()
    {
    }
}
