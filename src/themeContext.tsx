import React, { createContext, useContext } from 'react';

import { darkTheme, lightTheme, palettes, withHighContrast } from './theme';
import type { AppTheme, PaletteId } from './theme';
import { DEFAULT_SETTINGS } from './lib/settings';
import type { AppSettings } from './lib/settings';

export type ThemePreference = 'system' | 'dark' | 'light';

const ThemeContext = createContext<AppTheme>(darkTheme);
type BackgroundSettings = Pick<AppSettings, 'backgroundColor' | 'backgroundGradient' | 'backgroundImage' | 'backgroundImageBlur' | 'backgroundImageDarkness' | 'backgroundImageScale' | 'backgroundImageX' | 'backgroundImageY'>;
const BackgroundContext = createContext<BackgroundSettings>(DEFAULT_SETTINGS);

export function resolveTheme(
  preference: ThemePreference,
  systemScheme: string | null | undefined,
  highContrast = false,
  palette: PaletteId = 'stage',
): AppTheme {
  const mode = preference === 'system' ? systemScheme : preference;
  const base = palette !== 'stage'
    ? palettes[palette][mode === 'light' ? 'light' : 'dark']
    : mode === 'light' ? lightTheme : darkTheme;
  return highContrast ? withHighContrast(base) : base;
}

export function ThemeProvider({
  value,
  background,
  children,
}: {
  value: AppTheme;
  background: BackgroundSettings;
  children: React.ReactNode;
}) {
  return <ThemeContext.Provider value={value}><BackgroundContext.Provider value={background}>{children}</BackgroundContext.Provider></ThemeContext.Provider>;
}

export function useAppBackground() {
  return useContext(BackgroundContext);
}

export function backgroundSurfaceColor(color: string, background: BackgroundSettings) {
  return background.backgroundColor || background.backgroundImage || background.backgroundGradient !== 'none'
    ? `${color}80`
    : color;
}

export function useTheme() {
  return useContext(ThemeContext);
}
