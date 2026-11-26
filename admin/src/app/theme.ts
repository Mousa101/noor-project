import type { ThemeConfig } from 'antd'

/**
 * Ant Design theme mapped onto the NOOR design system (design/mobile/DESIGN.md). There are no approved admin
 * designs yet (UI_MAPPING §5.1); until there are, the admin app reuses the brand tokens and Ant Design's
 * default components without inventing a bespoke visual language.
 */
export const brand = {
  primaryAction: '#173C32',
  secondarySage: '#547B68',
  gold: '#D6B978',
  canvas: '#F8F6EF',
  card: '#FFFFFF',
  textMain: '#252B27',
  textSecondary: '#777D75',
  border: '#E8E4D8',
  error: '#ba1a1a',
} as const

export const adminTheme: ThemeConfig = {
  token: {
    colorPrimary: brand.primaryAction,
    colorInfo: brand.secondarySage,
    colorError: brand.error,
    colorText: brand.textMain,
    colorTextSecondary: brand.textSecondary,
    colorBorder: brand.border,
    colorBorderSecondary: brand.border,
    colorBgLayout: brand.canvas,
    colorBgContainer: brand.card,
    borderRadius: 12,
    fontFamily: "'IBM Plex Sans Arabic', system-ui, sans-serif",
    fontSize: 14,
  },
  components: {
    Layout: { siderBg: brand.primaryAction, headerBg: brand.card },
    Menu: {
      darkItemBg: brand.primaryAction,
      darkSubMenuItemBg: brand.primaryAction,
      darkItemSelectedBg: '#245447',
      darkItemSelectedColor: brand.gold,
    },
    Button: { primaryShadow: 'none' },
  },
}
