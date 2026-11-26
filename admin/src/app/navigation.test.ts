import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { Permissions } from '../auth/permissions'
import { sections, visibleSections } from './navigation'

describe('visibleSections', () => {
  it('shows only the dashboard to an admin without section permissions', () => {
    expect(visibleSections([]).map(s => s.key)).toEqual(['dashboard'])
  })

  it('shows the moderation sections to a content moderator but not user or system administration', () => {
    const keys = visibleSections([
      Permissions.ShortsReview,
      Permissions.ReportsReview,
      Permissions.CopyrightReview,
      Permissions.AppealsReview,
      Permissions.CreatorsVerify,
      Permissions.UsersRead,
    ]).map(s => s.key)

    expect(keys).toEqual(['dashboard', 'moderation', 'reports', 'copyright', 'appeals', 'creators', 'users'])
    expect(keys).not.toContain('roles')
    expect(keys).not.toContain('settings')
  })

  it('shows every section to a holder of every permission', () => {
    expect(visibleSections(Object.values(Permissions))).toHaveLength(sections.length)
  })
})

describe('permission catalogue', () => {
  it('matches the backend Identity contract exactly', () => {
    const contract = readFileSync(
      resolve(__dirname, '../../../backend/src/Modules/Identity/Noor.Modules.Identity.Contracts/Permissions.cs'),
      'utf8',
    )
    const backendCodes = [...contract.matchAll(/public const string \w+ = "([a-z.]+)";/g)].map(m => m[1]).sort()

    expect(Object.values(Permissions).sort()).toEqual(backendCodes)
  })
})
