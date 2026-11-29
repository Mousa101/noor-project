/**
 * Design tokens transcribed 1:1 from design/mobile/DESIGN.md ("Noor Spiritual Serenity").
 * Do not invent values here: a token that is not in the design system needs a design decision first.
 */

export type ColorScheme = 'light' | 'dark';

/** Material-3 colour roles from the DESIGN.md front matter (light) plus the documented dark palette. */
export const palette = {
  light: {
    background: '#fbf9f2',
    canvas: '#F8F6EF',
    surface: '#fbf9f2',
    surfaceCard: '#FFFFFF',
    surfaceContainerLowest: '#ffffff',
    surfaceContainerLow: '#f5f4ed',
    surfaceContainer: '#f0eee7',
    surfaceContainerHigh: '#eae8e1',
    surfaceContainerHighest: '#e4e2dc',
    onSurface: '#1b1c18',
    onSurfaceVariant: '#414845',
    textMain: '#252B27',
    textSecondary: '#777D75',
    border: '#E8E4D8',
    outline: '#717975',
    outlineVariant: '#c1c8c4',
    primary: '#00261d',
    onPrimary: '#ffffff',
    primaryContainer: '#173c32',
    onPrimaryContainer: '#80a799',
    primaryAction: '#173C32',
    secondary: '#406654',
    secondarySage: '#547B68',
    secondaryContainer: '#bfe9d2',
    onSecondaryContainer: '#446a58',
    tertiary: '#2b1f00',
    tertiaryContainer: '#453300',
    onTertiaryContainer: '#b69b5d',
    tertiaryFixed: '#fedf9b',
    tertiaryFixedDim: '#e1c381',
    gold: '#D6B978',
    error: '#ba1a1a',
    onError: '#ffffff',
    errorContainer: '#ffdad6',
    onErrorContainer: '#93000a',
    tabInactive: '#777D75',
    tabBar: 'rgba(255, 255, 255, 0.94)',
  },
  // Dark: canvas, card, text, border and primary action are documented in DESIGN.md. The remaining roles are
  // taken from the front matter's inverse/fixed tones; surfaceContainerHigh (#1c2f29) is interpolated between
  // card and border and needs design confirmation (UI_MAPPING §1).
  dark: {
    background: '#0E1A16',
    canvas: '#0E1A16',
    surface: '#0E1A16',
    surfaceCard: '#162621',
    surfaceContainerLowest: '#0E1A16',
    surfaceContainerLow: '#162621',
    surfaceContainer: '#162621',
    surfaceContainerHigh: '#1c2f29',
    surfaceContainerHighest: '#233830',
    onSurface: '#E8ECE9',
    onSurfaceVariant: '#98A29A',
    textMain: '#E8ECE9',
    textSecondary: '#98A29A',
    border: '#233830',
    outline: '#98A29A',
    outlineVariant: '#233830',
    primary: '#a8cfc1',
    onPrimary: '#002019',
    primaryContainer: '#245447',
    onPrimaryContainer: '#c3ebdc',
    primaryAction: '#245447',
    secondary: '#a6d0ba',
    secondarySage: '#a6d0ba',
    secondaryContainer: '#284e3d',
    onSecondaryContainer: '#c2ecd5',
    tertiary: '#e1c381',
    tertiaryContainer: '#58440e',
    onTertiaryContainer: '#fedf9b',
    tertiaryFixed: '#fedf9b',
    tertiaryFixedDim: '#e1c381',
    gold: '#D6B978',
    error: '#ffb4ab',
    onError: '#690005',
    errorContainer: '#93000a',
    // Dark pair of the front matter's on-error-container (Material 3 tonal inversion).
    onErrorContainer: '#ffdad6',
    tabInactive: '#98A29A',
    tabBar: 'rgba(22, 38, 33, 0.94)',
  },
} as const;

export type Palette = { [K in keyof (typeof palette)['light']]: string };

/**
 * Android addresses bundled fonts by file name, so each weight is its own family.
 * IBM Plex Sans Arabic also covers Latin glyphs for UI text; Inter is for translations and numerals;
 * Amiri is for sacred text (Quran and Hadith) only.
 */
export const fonts = {
  uiLight: 'IBMPlexSansArabic-Light',
  ui: 'IBMPlexSansArabic-Regular',
  uiMedium: 'IBMPlexSansArabic-Medium',
  uiSemiBold: 'IBMPlexSansArabic-SemiBold',
  uiBold: 'IBMPlexSansArabic-Bold',
  latin: 'Inter-Regular',
  latinMedium: 'Inter-Medium',
  latinSemiBold: 'Inter-SemiBold',
  sacred: 'Amiri-Regular',
  sacredBold: 'Amiri-Bold',
  icons: 'MaterialSymbolsOutlined',
  iconsFilled: 'MaterialSymbolsOutlinedFilled',
} as const;

/** Typography scale from DESIGN.md (px values map 1:1 to dp). */
export const typography = {
  headlineXl: { fontFamily: fonts.uiBold, fontSize: 32, lineHeight: 44, letterSpacing: -0.32 },
  headlineXlMobile: { fontFamily: fonts.uiBold, fontSize: 26, lineHeight: 36 },
  headlineLg: { fontFamily: fonts.uiSemiBold, fontSize: 24, lineHeight: 34 },
  headlineSm: { fontFamily: fonts.uiSemiBold, fontSize: 18, lineHeight: 26 },
  quranDisplay: { fontFamily: fonts.sacred, fontSize: 30, lineHeight: 62 },
  quranDisplayMobile: { fontFamily: fonts.sacred, fontSize: 24, lineHeight: 52 },
  bodyLg: { fontFamily: fonts.ui, fontSize: 16, lineHeight: 26 },
  bodyMd: { fontFamily: fonts.ui, fontSize: 14, lineHeight: 22 },
  bodySecondaryEn: { fontFamily: fonts.latin, fontSize: 13, lineHeight: 19 },
  labelMd: { fontFamily: fonts.uiMedium, fontSize: 12, lineHeight: 16 },
  labelNumeric: { fontFamily: fonts.latinSemiBold, fontSize: 14, lineHeight: 18, letterSpacing: 0.28 },
} as const;

export type TypographyVariant = keyof typeof typography;

/** rounded.* (rem × 16). */
export const radii = { sm: 4, default: 8, md: 12, lg: 16, xl: 24, full: 9999 } as const;

/** spacing.* (rem × 16). */
export const spacing = { xs: 4, sm: 8, md: 16, lg: 24, xl: 36, gutter: 16, margin: 20 } as const;

/** Layout constants from DESIGN.md "Layout & Spacing". */
export const layout = {
  screenMargin: 20,
  bottomNavHeight: 84,
  buttonHeight: 52,
} as const;

/** Elevation levels from DESIGN.md "Elevation & Depth". */
export const elevation = {
  /** Level 2: audio bar, bottom navigation, sheets. */
  floating: {
    shadowColor: 'rgb(23, 60, 50)',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.06,
    shadowRadius: 20,
    elevation: 4,
  },
  /** Level 3: focused spiritual element (gold double rim). */
  focusedRim: 'rgba(214, 185, 120, 0.45)',
  focusedBloom: 'rgba(214, 185, 120, 0.15)',
} as const;
