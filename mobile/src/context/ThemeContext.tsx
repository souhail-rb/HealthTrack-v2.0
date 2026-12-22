import AsyncStorage from '@react-native-async-storage/async-storage';
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { Appearance } from 'react-native';

export type ThemeMode = 'dark' | 'light';

// Same tokens as the web app's templates.
const palettes = {
  dark: {
    background: '#0A0D12',
    surface: '#141920',
    surface2: '#1C2330',
    border: '#252D3A',
    text: '#F0F4F8',
    textMuted: '#8A97A8',
    accent: '#00E5C3',
    accentDim: 'rgba(0,229,195,0.12)',
    onAccent: '#0A0D12',
    gold: '#F5C842',
    goldDim: 'rgba(245,200,66,0.12)',
    indigo: '#7C8EFF',
    indigoDim: 'rgba(124,142,255,0.12)',
    warn: '#FF9B5E',
    warnDim: 'rgba(255,155,94,0.12)',
    danger: '#FF5E5E',
    dangerDim: 'rgba(255,94,94,0.12)',
  },
  light: {
    background: '#F8FAFC',
    surface: '#FFFFFF',
    surface2: '#F1F5F9',
    border: '#E2E8F0',
    text: '#0F172A',
    textMuted: '#475569',
    accent: '#0D9488',
    accentDim: 'rgba(13,148,136,0.10)',
    onAccent: '#FFFFFF',
    gold: '#B45309',
    goldDim: 'rgba(245,158,11,0.14)',
    indigo: '#4F5FD6',
    indigoDim: 'rgba(79,95,214,0.10)',
    warn: '#C2410C',
    warnDim: 'rgba(249,115,22,0.12)',
    danger: '#DC2626',
    dangerDim: 'rgba(220,38,38,0.10)',
  },
} as const satisfies Record<ThemeMode, Record<string, string>>;

export type Colors = Record<keyof (typeof palettes)['dark'], string>;

interface ThemeValue {
  mode: ThemeMode;
  colors: Colors;
  toggleTheme: () => void;
}

const STORAGE_KEY = 'ht_theme';
const ThemeContext = createContext<ThemeValue | null>(null);

export function ThemeProvider({ children }: { children: ReactNode }) {
  // null until the saved preference is read, so the wrong theme never flashes.
  const [mode, setMode] = useState<ThemeMode | null>(null);

  useEffect(() => {
    const fallback: ThemeMode = Appearance.getColorScheme() === 'light' ? 'light' : 'dark';
    AsyncStorage.getItem(STORAGE_KEY)
      .then((saved) => setMode(saved === 'light' || saved === 'dark' ? saved : fallback))
      .catch(() => setMode(fallback));
  }, []);

  const toggleTheme = useCallback(() => {
    const next: ThemeMode = mode === 'dark' ? 'light' : 'dark';
    setMode(next);
    AsyncStorage.setItem(STORAGE_KEY, next).catch(() => {}); // still applies for this run
  }, [mode]);

  const value = useMemo(
    () => (mode ? { mode, colors: palettes[mode], toggleTheme } : null),
    [mode, toggleTheme],
  );
  return value && <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme(): ThemeValue {
  const value = useContext(ThemeContext);
  if (!value) throw new Error('useTheme must be used inside ThemeProvider');
  return value;
}

/** Builds a StyleSheet from the active palette. Pass a function defined outside the component. */
export function useThemedStyles<T>(factory: (colors: Colors) => T): T {
  const { colors } = useTheme();
  return useMemo(() => factory(colors), [factory, colors]);
}
