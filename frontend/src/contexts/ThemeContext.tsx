'use client';

import React, { createContext, useContext, useState, useEffect, ReactNode } from 'react';
import {
  Theme,
  ThemeColors,
  themePresets,
  defaultTheme,
  applyTheme,
  saveTheme,
  loadTheme,
  createCustomTheme,
} from '@/lib/themes';

interface ThemeContextType {
  currentTheme: Theme;
  setTheme: (theme: Theme) => void;
  setCustomTheme: (colors: ThemeColors) => void;
  presets: Theme[];
  isDark: boolean;
  toggleMode: () => void;
}

const ThemeContext = createContext<ThemeContextType | undefined>(undefined);

interface ThemeProviderProps {
  children: ReactNode;
}

export function ThemeProvider({ children }: ThemeProviderProps) {
  const [currentTheme, setCurrentTheme] = useState<Theme>(defaultTheme);
  const [mounted, setMounted] = useState(false);

  // Load theme on mount
  useEffect(() => {
    const savedTheme = loadTheme();
    if (savedTheme) {
      setCurrentTheme(savedTheme);
      applyTheme(savedTheme);
    } else {
      applyTheme(defaultTheme);
    }
    setMounted(true);
  }, []);

  // Apply theme when it changes
  const setTheme = (theme: Theme) => {
    setCurrentTheme(theme);
    applyTheme(theme);
    saveTheme(theme);
  };

  // Set custom theme with user-picked colors
  const setCustomTheme = (colors: ThemeColors) => {
    const customTheme = createCustomTheme(colors);
    setTheme(customTheme);
  };

  // Determine if current theme is dark mode
  const isDark = currentTheme.id.startsWith('dark-');

  // Toggle between light and dark mode (keeping the same color)
  const toggleMode = () => {
    const currentColor = currentTheme.id.replace('light-', '').replace('dark-', '');
    const newPrefix = isDark ? 'light-' : 'dark-';
    const newThemeId = newPrefix + currentColor;

    // Find the preset with the new ID
    const newTheme = themePresets.find((t) => t.id === newThemeId);

    if (newTheme) {
      setTheme(newTheme);
    } else if (currentTheme.isCustom) {
      // For custom themes, toggle the base colors but keep main color
      const newColors: ThemeColors = {
        main: currentTheme.colors.main,
        mainAccent: currentTheme.colors.mainAccent,
        background: isDark ? '#ffffff' : '#1a1a1a',
        foreground: isDark ? '#f9f9f9' : '#2a2a2a',
        border: isDark ? '#000000' : '#ffffff',
        shadow: '#000000',
        text: isDark ? '#000000' : '#ffffff',
        textSecondary: isDark ? '#555555' : '#b0b0b0',
      };
      setCustomTheme(newColors);
    }
  };

  // Prevent flash of wrong theme
  if (!mounted) {
    return null;
  }

  return (
    <ThemeContext.Provider
      value={{
        currentTheme,
        setTheme,
        setCustomTheme,
        presets: themePresets,
        isDark,
        toggleMode,
      }}
    >
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme() {
  const context = useContext(ThemeContext);
  if (context === undefined) {
    throw new Error('useTheme must be used within a ThemeProvider');
  }
  return context;
}
