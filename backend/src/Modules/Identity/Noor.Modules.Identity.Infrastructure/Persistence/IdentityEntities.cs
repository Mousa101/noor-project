using Microsoft.AspNetCore.Identity;

namespace Noor.Modules.Identity.Infrastructure.Persistence;

public enum UserStatus
{
    Active = 1,

    /// <summary>Can sign in and read, but cannot publish, report, follow or appeal (AUTHENTICATION §6, Phase 6).</summary>
    Suspended = 2,

    Deleted = 3,
}

/// <summary>A registered account. Guests never have one (ADR-004).</summary>
public sealed class NoorUser : IdentityUser<Guid>
{
    public string DisplayName { get; set; } = string.Empty;

    public UserStatus Status { get; set; } = UserStatus.Active;

    public DateTime CreatedAtUtc { get; set; }

    public DateTime? DeletedAtUtc { get; set; }
}

public sealed class NoorRole : IdentityRole<Guid>
{
    public string DisplayName { get; set; } = string.Empty;
}

/// <summary>Permission catalogue row, seeded from <c>Contracts.Permissions</c>.</summary>
public sealed class PermissionEntity
{
    public string Code { get; set; } = string.Empty;
}

public sealed class RolePermissionGrant
{
    public Guid RoleId { get; set; }

    public string PermissionCode { get; set; } = string.Empty;
}
