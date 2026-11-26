using Noor.BuildingBlocks.Contracts;

namespace Noor.Modules.Identity.Contracts;

/// <summary>
/// A person created a NOOR account (email or Google). The Users module creates the profile from this event.
/// Guests never produce this event: they have no server identity (ADR-004).
/// </summary>
public sealed record UserRegistered(Guid UserId, string Email, string DisplayName, string Method) : IntegrationEvent;
