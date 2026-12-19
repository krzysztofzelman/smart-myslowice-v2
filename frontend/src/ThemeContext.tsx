import { createContext, useContext } from 'react';
import type { Theme, ThemeMode } from './hooks/useTheme';

export interface ThemeContextValue {
  theme: Theme;
  mode: ThemeMode;
  setMode: (mode: ThemeMode) => void;
  cycleTheme: () => void;
}

export const ThemeContext = createContext<ThemeContextValue>({
  theme: 'dark',
  mode: 'auto',
  setMode: () => {},
  cycleTheme: () => {},
});

export const useThemeContext = () => useContext(ThemeContext);
