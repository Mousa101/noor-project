namespace Noor.BuildingBlocks.Application.Abstractions;

/// <summary>
/// The caller of the current request. Guests are unauthenticated: NOOR keeps no server identity for them
/// (ADR-004), so <see cref="UserId"/> is null for guest requests.
/// </summary>
public interface ICurrentUser
{
    bool IsAuthenticated { get; }

    Guid? UserId { get; }

    bool HasPermission(string permission);
}
