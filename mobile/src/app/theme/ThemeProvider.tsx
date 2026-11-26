import React, { createContext, useContext, useMemo } from 'react';
import { useColorScheme } from 'react-native';
import { usePreferences } from '../../shared/preferences/preferencesStore';
import { ColorScheme, Palette, palette } from './tokens';

export interface Theme {
  scheme: ColorScheme;
  colors: Palette;
}

const ThemeContext = createContext<Theme>({ scheme: 'light', colors: palette.light });

/** Resolves the theme from the user's preference (screen 26: auto / light / dark) and the system setting. */
export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const system = useColorScheme();
  const preference = usePreferences(state => state.theme);
  const scheme: ColorScheme = preference === 'auto' ? (system === 'dark' ? 'dark' : 'light') : preference;

  const value = useMemo<Theme>(() => ({ scheme, colors: palette[scheme] }), [scheme]);
  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export const useTheme = () => useContext(ThemeContext);
