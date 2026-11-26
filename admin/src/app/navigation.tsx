import {
  AudioOutlined,
  AuditOutlined,
  BookOutlined,
  CopyrightOutlined,
  DashboardOutlined,
  FlagOutlined,
  InboxOutlined,
  SafetyCertificateOutlined,
  SettingOutlined,
  SolutionOutlined,
  TeamOutlined,
  UndoOutlined,
} from '@ant-design/icons'
import type { ReactNode } from 'react'
import { Permissions } from '../auth/permissions'

/**
 * Admin sections and the permission each requires (AUTHENTICATION §7, UI_MAPPING §5.1). Only Dashboard exists
 * in Phase 1. The others are listed so that permission-based navigation can be built and tested now, and they
 * open a "pending" page until their admin designs are approved and the phase that builds them arrives.
 */
export interface AdminSection {
  key: string
  path: string
  label: string
  icon: ReactNode
  /** Required permission; undefined means any signed-in admin. */
  permission?: string
  /** Roadmap phase that delivers the section; undefined means available now. */
  phase?: 5 | 6
}

export const sections: AdminSection[] = [
  { key: 'dashboard', path: '/', label: 'لوحة المتابعة', icon: <DashboardOutlined /> },
  { key: 'moderation', path: '/moderation', label: 'مراجعة المقاطع', icon: <InboxOutlined />, permission: Permissions.ShortsReview, phase: 5 },
  { key: 'reports', path: '/reports', label: 'البلاغات', icon: <FlagOutlined />, permission: Permissions.ReportsReview, phase: 5 },
  { key: 'copyright', path: '/copyright', label: 'حقوق الملكية', icon: <CopyrightOutlined />, permission: Permissions.CopyrightReview, phase: 5 },
  { key: 'appeals', path: '/appeals', label: 'الطعون', icon: <UndoOutlined />, permission: Permissions.AppealsReview, phase: 5 },
  { key: 'creators', path: '/creators', label: 'صناع المحتوى', icon: <SafetyCertificateOutlined />, permission: Permissions.CreatorsVerify, phase: 6 },
  { key: 'content', path: '/content', label: 'المحتوى القرآني', icon: <BookOutlined />, permission: Permissions.ContentQuranImport, phase: 6 },
  { key: 'audio', path: '/audio', label: 'القراء والتلاوات', icon: <AudioOutlined />, permission: Permissions.AudioRecitersManage, phase: 6 },
  { key: 'users', path: '/users', label: 'المستخدمون', icon: <TeamOutlined />, permission: Permissions.UsersRead, phase: 6 },
  { key: 'roles', path: '/roles', label: 'الأدوار والصلاحيات', icon: <SolutionOutlined />, permission: Permissions.RolesAssign, phase: 6 },
  { key: 'audit', path: '/audit', label: 'سجل التدقيق', icon: <AuditOutlined />, permission: Permissions.AuditRead, phase: 6 },
  { key: 'settings', path: '/settings', label: 'إعدادات النظام', icon: <SettingOutlined />, permission: Permissions.SettingsManage, phase: 6 },
]

/** Sections the admin may open. The server enforces the same rule on every request. */
export function visibleSections(permissions: readonly string[]): AdminSection[] {
  return sections.filter(section => !section.permission || permissions.includes(section.permission))
}
