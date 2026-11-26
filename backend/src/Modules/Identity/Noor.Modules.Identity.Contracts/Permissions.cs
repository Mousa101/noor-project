namespace Noor.Modules.Identity.Contracts;

/// <summary>
/// Admin permission codes (AUTHENTICATION §7). Permissions are code; roles are data. Other modules
/// reference these constants to protect their admin endpoints.
/// </summary>
public static class Permissions
{
    public const string ShortsReview = "shorts.review";
    public const string ShortsRemove = "shorts.remove";
    public const string ReportsReview = "reports.review";
    public const string CopyrightReview = "copyright.review";
    public const string AppealsReview = "appeals.review";
    public const string SeriesCurate = "series.curate";
    public const string CreatorsVerify = "creators.verify";
    public const string ContentQuranImport = "content.quran.import";
    public const string ContentTafsirManage = "content.tafsir.manage";
    public const string ContentAdhkarManage = "content.adhkar.manage";
    public const string ContentInspirationManage = "content.inspiration.manage";
    public const string AudioRecitersManage = "audio.reciters.manage";
    public const string AudioRecitationsImport = "audio.recitations.import";
    public const string AudioAdhanManage = "audio.adhan.manage";
    public const string UsersRead = "users.read";
    public const string UsersSuspend = "users.suspend";
    public const string UsersSessionsRevoke = "users.sessions.revoke";
    public const string RolesAssign = "roles.assign";
    public const string AuditRead = "audit.read";
    public const string SettingsManage = "settings.manage";

    public static IReadOnlyList<string> All { get; } =
    [
        ShortsReview, ShortsRemove, ReportsReview, CopyrightReview, AppealsReview, SeriesCurate, CreatorsVerify,
        ContentQuranImport, ContentTafsirManage, ContentAdhkarManage, ContentInspirationManage,
        AudioRecitersManage, AudioRecitationsImport, AudioAdhanManage,
        UsersRead, UsersSuspend, UsersSessionsRevoke, RolesAssign, AuditRead, SettingsManage,
    ];
}
