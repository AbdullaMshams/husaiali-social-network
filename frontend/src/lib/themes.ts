// Theme Configuration with Light/Dark Modes and Color Presets

export interface ThemeColors {
  main: string;
  mainAccent: string;
  background: string;
  foreground: string;
  border: string;
  shadow: string;
  text: string;
  textSecondary: string;
}

export interface Theme {
  id: string;
  name: string;
  colors: ThemeColors;
  isCustom?: boolean;
}

// Light Mode Base
const lightBase: Omit<ThemeColors, 'main' | 'mainAccent'> = {
  background: '#ffffff',
  foreground: '#f9f9f9',
  border: '#000000',
  shadow: '#000000',
  text: '#000000',
  textSecondary: '#555555',
};

// Dark Mode Base
const darkBase: Omit<ThemeColors, 'main' | 'mainAccent'> = {
  background: '#1a1a1a',
  foreground: '#3a3a3a',
  border: '#000000',
  shadow: '#000000',
  text: '#ffffff',
  textSecondary: '#c0c0c0',
};

// Predefined Theme Presets
export const themePresets: Theme[] = [
  // Light Mode Variants
  {
    id: 'light-orange',
    name: 'Light Orange',
    colors: {
      ...lightBase,
      main: '#ff6b00',
      mainAccent: '#ff8533',
    },
  },
  {
    id: 'light-blue',
    name: 'Light Blue',
    colors: {
      ...lightBase,
      main: '#0066ff',
      mainAccent: '#3385ff',
    },
  },
  {
    id: 'light-purple',
    name: 'Light Purple',
    colors: {
      ...lightBase,
      main: '#8b5cf6',
      mainAccent: '#a78bfa',
    },
  },
  {
    id: 'light-green',
    name: 'Light Green',
    colors: {
      ...lightBase,
      main: '#10b981',
      mainAccent: '#34d399',
    },
  },
  {
    id: 'light-red',
    name: 'Light Red',
    colors: {
      ...lightBase,
      main: '#ef4444',
      mainAccent: '#f87171',
    },
  },
  {
    id: 'light-pink',
    name: 'Light Pink',
    colors: {
      ...lightBase,
      main: '#ec4899',
      mainAccent: '#f472b6',
    },
  },

  // Dark Mode Variants
  {
    id: 'dark-orange',
    name: 'Dark Orange',
    colors: {
      ...darkBase,
      main: '#ff6b00',
      mainAccent: '#ff8533',
    },
  },
  {
    id: 'dark-blue',
    name: 'Dark Blue',
    colors: {
      ...darkBase,
      main: '#0066ff',
      mainAccent: '#3385ff',
    },
  },
  {
    id: 'dark-purple',
    name: 'Dark Purple',
    colors: {
      ...darkBase,
      main: '#8b5cf6',
      mainAccent: '#a78bfa',
    },
  },
  {
    id: 'dark-green',
    name: 'Dark Green',
    colors: {
      ...darkBase,
      main: '#10b981',
      mainAccent: '#34d399',
    },
  },
  {
    id: 'dark-red',
    name: 'Dark Red',
    colors: {
      ...darkBase,
      main: '#ef4444',
      mainAccent: '#f87171',
    },
  },
  {
    id: 'dark-pink',
    name: 'Dark Pink',
    colors: {
      ...darkBase,
      main: '#ec4899',
      mainAccent: '#f472b6',
    },
  },
];

// Default theme
export const defaultTheme = themePresets[0]; // light-orange

// Apply theme to document root
export function applyTheme(theme: Theme) {
  const root = document.documentElement;

  root.style.setProperty('--main', theme.colors.main);
  root.style.setProperty('--mainAccent', theme.colors.mainAccent);
  root.style.setProperty('--background', theme.colors.background);
  root.style.setProperty('--foreground', theme.colors.foreground);
  root.style.setProperty('--border', theme.colors.border);
  root.style.setProperty('--shadow', theme.colors.shadow);
  root.style.setProperty('--text', theme.colors.text);
  root.style.setProperty('--text-secondary', theme.colors.textSecondary);
}

// Save theme to localStorage
export function saveTheme(theme: Theme) {
  localStorage.setItem('user-theme', JSON.stringify(theme));
}

// Load theme from localStorage
export function loadTheme(): Theme | null {
  const saved = localStorage.getItem('user-theme');
  if (saved) {
    try {
      return JSON.parse(saved);
    } catch (error) {
      console.error('Failed to parse saved theme:', error);
      return null;
    }
  }
  return null;
}

// Create custom theme
export function createCustomTheme(colors: ThemeColors): Theme {
  return {
    id: 'custom',
    name: 'Custom',
    colors,
    isCustom: true,
  };
}

// Helper to determine if theme is dark mode
export function isDarkMode(theme: Theme): boolean {
  return theme.id.startsWith('dark-') || theme.colors.background === darkBase.background;
}
