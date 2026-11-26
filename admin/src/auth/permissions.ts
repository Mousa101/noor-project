/**
 * Permission codes, mirroring backend `Noor.Modules.Identity.Contracts.Permissions`. A test compares this list
 * with backend/src/Modules/Identity/Noor.Modules.Identity.Contracts/Permissions.cs so the two cannot drift.
 */
export const Permissions = {
  ShortsReview: 'shorts.review',
  ShortsRemove: 'shorts.remove',
  ReportsReview: 'reports.review',
  CopyrightReview: 'copyright.review',
  AppealsReview: 'appeals.review',
  SeriesCurate: 'series.curate',
  CreatorsVerify: 'creators.verify',
  ContentQuranImport: 'content.quran.import',
  ContentTafsirManage: 'content.tafsir.manage',
  ContentAdhkarManage: 'content.adhkar.manage',
  ContentInspirationManage: 'content.inspiration.manage',
  AudioRecitersManage: 'audio.reciters.manage',
  AudioRecitationsImport: 'audio.recitations.import',
  AudioAdhanManage: 'audio.adhan.manage',
  UsersRead: 'users.read',
  UsersSuspend: 'users.suspend',
  UsersSessionsRevoke: 'users.sessions.revoke',
  RolesAssign: 'roles.assign',
  AuditRead: 'audit.read',
  SettingsManage: 'settings.manage',
} as const

/** Arabic names of the five admin roles (AdminRoles in the backend). */
export const roleLabels: Record<string, string> = {
  SuperAdmin: 'مدير عام',
  ContentModerator: 'مشرف المحتوى',
  QuranContentManager: 'مسؤول المحتوى القرآني',
  AudioManager: 'مسؤول الصوتيات',
  UserManager: 'مسؤول المستخدمين',
}
