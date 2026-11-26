using Noor.Modules.Identity.Contracts;

namespace Noor.Modules.Identity.Domain.Roles;

/// <summary>
/// The five initial admin roles and their permissions (AUTHENTICATION §7). Seeded into the database by
/// migration; role ids are fixed so that seed data is deterministic.
/// </summary>
public static class AdminRoles
{
    public const string SuperAdmin = "SuperAdmin";
    public const string ContentModerator = "ContentModerator";
    public const string QuranContentManager = "QuranContentManager";
    public const string AudioManager = "AudioManager";
    public const string UserManager = "UserManager";

    public static IReadOnlyList<AdminRoleDefinition> All { get; } =
    [
        new(Guid.Parse("0198a000-0000-7000-8000-000000000001"), SuperAdmin, "Super Admin", Permissions.All),
        new(Guid.Parse("0198a000-0000-7000-8000-000000000002"), ContentModerator, "Content Moderator",
        [
            Permissions.ShortsReview, Permissions.ShortsRemove, Permissions.ReportsReview, Permissions.CopyrightReview,
            Permissions.AppealsReview, Permissions.SeriesCurate, Permissions.CreatorsVerify, Permissions.UsersRead,
        ]),
        new(Guid.Parse("0198a000-0000-7000-8000-000000000003"), QuranContentManager, "Quran Content Manager",
        [
            Permissions.ContentQuranImport, Permissions.ContentTafsirManage, Permissions.ContentAdhkarManage,
            Permissions.ContentInspirationManage,
        ]),
        new(Guid.Parse("0198a000-0000-7000-8000-000000000004"), AudioManager, "Audio Manager",
        [
            Permissions.AudioRecitersManage, Permissions.AudioRecitationsImport, Permissions.AudioAdhanManage,
        ]),
        new(Guid.Parse("0198a000-0000-7000-8000-000000000005"), UserManager, "User Manager",
        [
            Permissions.UsersRead, Permissions.UsersSuspend, Permissions.UsersSessionsRevoke,
        ]),
    ];
}

public sealed record AdminRoleDefinition(Guid Id, string Name, string DisplayName, IReadOnlyList<string> Permissions);
