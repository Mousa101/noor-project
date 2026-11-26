namespace Noor.SharedKernel.Domain;

/// <summary>Base type for entities identified by <typeparamref name="TId"/>.</summary>
public abstract class Entity<TId>
    where TId : notnull
{
    protected Entity(TId id) => Id = id;

    /// <summary>Required by EF Core materialisation.</summary>
    protected Entity() => Id = default!;

    public TId Id { get; protected set; }
}
