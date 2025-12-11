'use client';

import React, { useState } from 'react';
import { useTheme } from '@/contexts/ThemeContext';
import { Theme, ThemeColors } from '@/lib/themes';
import { Moon, Sun } from 'lucide-react';

export default function ThemeSwitcher() {
  const { currentTheme, setTheme, setCustomTheme, presets, isDark, toggleMode } = useTheme();
  const [showCustomPicker, setShowCustomPicker] = useState(false);
  const [customColors, setCustomColors] = useState<ThemeColors>(currentTheme.colors);

  // Filter presets by mode
  const lightPresets = presets.filter((p) => p.id.startsWith('light-'));
  const darkPresets = presets.filter((p) => p.id.startsWith('dark-'));
  const currentPresets = isDark ? darkPresets : lightPresets;

  const handlePresetClick = (theme: Theme) => {
    setTheme(theme);
    setShowCustomPicker(false);
  };

  const handleCustomColorChange = (key: keyof ThemeColors, value: string) => {
    setCustomColors((prev) => ({
      ...prev,
      [key]: value,
    }));
  };

  const applyCustomTheme = () => {
    setCustomTheme(customColors);
  };

  return (
    <div className="w-full max-w-4xl mx-auto p-6">
      {/* Header */}
      <div className="mb-6">
        <h2 className="text-2xl font-bold mb-2 text-[var(--text)]">Theme Settings</h2>
        <p className="text-sm text-[var(--text-secondary)]">
          Customize your experience with themes and colors
        </p>
      </div>

      {/* Light/Dark Mode Toggle */}
      <div className="mb-8">
        <div className="flex items-center gap-4">
          <span className="font-bold text-[var(--text)]">Mode:</span>
          <button
            onClick={toggleMode}
            className="px-6 py-2 bg-[var(--main)] text-[var(--background)] font-bold border-4 border-[var(--border)] rounded-base shadow-[4px_4px_0px_0px_var(--shadow)] hover:translate-x-[2px] hover:translate-y-[2px] hover:shadow-[2px_2px_0px_0px_var(--shadow)] transition-all flex items-center gap-2"
          >
            {isDark ? (
              <>
                <Sun className="size-5" />
                <span>Switch to Light Mode</span>
              </>
            ) : (
              <>
                <Moon className="size-5" />
                <span>Switch to Dark Mode</span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* Preset Themes */}
      <div className="mb-8">
        <h3 className="font-bold mb-4 text-lg text-[var(--text)]">Color Presets</h3>
        <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
          {currentPresets.map((preset) => (
            <button
              key={preset.id}
              onClick={() => handlePresetClick(preset)}
              className={`p-4 border-4 border-[var(--border)] rounded-base ${
                currentTheme.id === preset.id
                  ? 'shadow-[6px_6px_0px_0px_var(--shadow)] bg-[var(--main)]'
                  : 'shadow-[4px_4px_0px_0px_var(--shadow)] bg-[var(--foreground)]'
              } hover:translate-x-[2px] hover:translate-y-[2px] hover:shadow-[2px_2px_0px_0px_var(--shadow)] transition-all`}
            >
              <div className="flex items-center gap-3">
                <div
                  className="w-12 h-12 border-4 border-[var(--border)] rounded-base shadow-[2px_2px_0px_0px_var(--shadow)]"
                  style={{ backgroundColor: preset.colors.main }}
                />
                <span
                  className={`font-bold ${
                    currentTheme.id === preset.id ? 'text-[var(--background)]' : 'text-[var(--text)]'
                  }`}
                >
                  {preset.name.replace(/^(Light|Dark) /, '')}
                </span>
              </div>
            </button>
          ))}
        </div>
      </div>

      {/* Custom Color Picker Toggle */}
      <div className="mb-6">
        <button
          onClick={() => {
            setShowCustomPicker(!showCustomPicker);
            if (!showCustomPicker) {
              setCustomColors(currentTheme.colors);
            }
          }}
          className="px-6 py-2 bg-[var(--foreground)] text-[var(--text)] border-4 border-[var(--border)] rounded-base shadow-[4px_4px_0px_0px_var(--shadow)] hover:translate-x-[2px] hover:translate-y-[2px] hover:shadow-[2px_2px_0px_0px_var(--shadow)] transition-all font-bold"
        >
          {showCustomPicker ? 'Hide Custom Colors' : 'Create Custom Theme'}
        </button>
      </div>

      {/* Custom Color Picker */}
      {showCustomPicker && (
        <div className="p-6 bg-[var(--foreground)] border-4 border-[var(--border)] rounded-base shadow-[8px_8px_0px_0px_var(--shadow)]">
          <h3 className="font-bold mb-4 text-lg text-[var(--text)]">Custom Color Picker</h3>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-6">
            {/* Main Color */}
            <div className="flex flex-col gap-2">
              <label className="font-bold text-sm text-[var(--text)]">Main Color</label>
              <div className="flex gap-2 items-center">
                <input
                  type="color"
                  value={customColors.main}
                  onChange={(e) => handleCustomColorChange('main', e.target.value)}
                  className="w-16 h-12 border-4 border-[var(--border)] rounded-base cursor-pointer shadow-[4px_4px_0px_0px_var(--shadow)]"
                />
                <input
                  type="text"
                  value={customColors.main}
                  onChange={(e) => handleCustomColorChange('main', e.target.value)}
                  className="flex-1 px-3 py-2 border-4 border-[var(--border)] rounded-base bg-[var(--background)] text-[var(--text)] font-mono text-sm shadow-[4px_4px_0px_0px_var(--shadow)] focus:outline-none focus:translate-x-[2px] focus:translate-y-[2px] focus:shadow-[2px_2px_0px_0px_var(--shadow)] transition-all placeholder:text-[var(--text-secondary)]"
                  placeholder="#ff6b00"
                />
              </div>
            </div>

            {/* Main Accent */}
            <div className="flex flex-col gap-2">
              <label className="font-bold text-sm text-[var(--text)]">Main Accent</label>
              <div className="flex gap-2 items-center">
                <input
                  type="color"
                  value={customColors.mainAccent}
                  onChange={(e) => handleCustomColorChange('mainAccent', e.target.value)}
                  className="w-16 h-12 border-4 border-[var(--border)] rounded-base cursor-pointer shadow-[4px_4px_0px_0px_var(--shadow)]"
                />
                <input
                  type="text"
                  value={customColors.mainAccent}
                  onChange={(e) => handleCustomColorChange('mainAccent', e.target.value)}
                  className="flex-1 px-3 py-2 border-4 border-[var(--border)] rounded-base bg-[var(--background)] text-[var(--text)] font-mono text-sm shadow-[4px_4px_0px_0px_var(--shadow)] focus:outline-none focus:translate-x-[2px] focus:translate-y-[2px] focus:shadow-[2px_2px_0px_0px_var(--shadow)] transition-all placeholder:text-[var(--text-secondary)]"
                  placeholder="#ff8533"
                />
              </div>
            </div>

            {/* Background */}
            <div className="flex flex-col gap-2">
              <label className="font-bold text-sm text-[var(--text)]">Background</label>
              <div className="flex gap-2 items-center">
                <input
                  type="color"
                  value={customColors.background}
                  onChange={(e) => handleCustomColorChange('background', e.target.value)}
                  className="w-16 h-12 border-4 border-[var(--border)] rounded-base cursor-pointer shadow-[4px_4px_0px_0px_var(--shadow)]"
                />
                <input
                  type="text"
                  value={customColors.background}
                  onChange={(e) => handleCustomColorChange('background', e.target.value)}
                  className="flex-1 px-3 py-2 border-4 border-[var(--border)] rounded-base bg-[var(--background)] text-[var(--text)] font-mono text-sm shadow-[4px_4px_0px_0px_var(--shadow)] focus:outline-none focus:translate-x-[2px] focus:translate-y-[2px] focus:shadow-[2px_2px_0px_0px_var(--shadow)] transition-all placeholder:text-[var(--text-secondary)]"
                  placeholder="#ffffff"
                />
              </div>
            </div>

            {/* Foreground */}
            <div className="flex flex-col gap-2">
              <label className="font-bold text-sm text-[var(--text)]">Foreground</label>
              <div className="flex gap-2 items-center">
                <input
                  type="color"
                  value={customColors.foreground}
                  onChange={(e) => handleCustomColorChange('foreground', e.target.value)}
                  className="w-16 h-12 border-4 border-[var(--border)] rounded-base cursor-pointer shadow-[4px_4px_0px_0px_var(--shadow)]"
                />
                <input
                  type="text"
                  value={customColors.foreground}
                  onChange={(e) => handleCustomColorChange('foreground', e.target.value)}
                  className="flex-1 px-3 py-2 border-4 border-[var(--border)] rounded-base bg-[var(--background)] text-[var(--text)] font-mono text-sm shadow-[4px_4px_0px_0px_var(--shadow)] focus:outline-none focus:translate-x-[2px] focus:translate-y-[2px] focus:shadow-[2px_2px_0px_0px_var(--shadow)] transition-all placeholder:text-[var(--text-secondary)]"
                  placeholder="#f9f9f9"
                />
              </div>
            </div>

            {/* Border */}
            <div className="flex flex-col gap-2">
              <label className="font-bold text-sm text-[var(--text)]">Border</label>
              <div className="flex gap-2 items-center">
                <input
                  type="color"
                  value={customColors.border}
                  onChange={(e) => handleCustomColorChange('border', e.target.value)}
                  className="w-16 h-12 border-4 border-[var(--border)] rounded-base cursor-pointer shadow-[4px_4px_0px_0px_var(--shadow)]"
                />
                <input
                  type="text"
                  value={customColors.border}
                  onChange={(e) => handleCustomColorChange('border', e.target.value)}
                  className="flex-1 px-3 py-2 border-4 border-[var(--border)] rounded-base bg-[var(--background)] text-[var(--text)] font-mono text-sm shadow-[4px_4px_0px_0px_var(--shadow)] focus:outline-none focus:translate-x-[2px] focus:translate-y-[2px] focus:shadow-[2px_2px_0px_0px_var(--shadow)] transition-all placeholder:text-[var(--text-secondary)]"
                  placeholder="#000000"
                />
              </div>
            </div>

            {/* Shadow */}
            <div className="flex flex-col gap-2">
              <label className="font-bold text-sm text-[var(--text)]">Shadow</label>
              <div className="flex gap-2 items-center">
                <input
                  type="color"
                  value={customColors.shadow}
                  onChange={(e) => handleCustomColorChange('shadow', e.target.value)}
                  className="w-16 h-12 border-4 border-[var(--border)] rounded-base cursor-pointer shadow-[4px_4px_0px_0px_var(--shadow)]"
                />
                <input
                  type="text"
                  value={customColors.shadow}
                  onChange={(e) => handleCustomColorChange('shadow', e.target.value)}
                  className="flex-1 px-3 py-2 border-4 border-[var(--border)] rounded-base bg-[var(--background)] text-[var(--text)] font-mono text-sm shadow-[4px_4px_0px_0px_var(--shadow)] focus:outline-none focus:translate-x-[2px] focus:translate-y-[2px] focus:shadow-[2px_2px_0px_0px_var(--shadow)] transition-all placeholder:text-[var(--text-secondary)]"
                  placeholder="#000000"
                />
              </div>
            </div>

            {/* Text */}
            <div className="flex flex-col gap-2">
              <label className="font-bold text-sm text-[var(--text)]">Text</label>
              <div className="flex gap-2 items-center">
                <input
                  type="color"
                  value={customColors.text}
                  onChange={(e) => handleCustomColorChange('text', e.target.value)}
                  className="w-16 h-12 border-4 border-[var(--border)] rounded-base cursor-pointer shadow-[4px_4px_0px_0px_var(--shadow)]"
                />
                <input
                  type="text"
                  value={customColors.text}
                  onChange={(e) => handleCustomColorChange('text', e.target.value)}
                  className="flex-1 px-3 py-2 border-4 border-[var(--border)] rounded-base bg-[var(--background)] text-[var(--text)] font-mono text-sm shadow-[4px_4px_0px_0px_var(--shadow)] focus:outline-none focus:translate-x-[2px] focus:translate-y-[2px] focus:shadow-[2px_2px_0px_0px_var(--shadow)] transition-all placeholder:text-[var(--text-secondary)]"
                  placeholder="#000000"
                />
              </div>
            </div>

            {/* Text Secondary */}
            <div className="flex flex-col gap-2">
              <label className="font-bold text-sm text-[var(--text)]">Text Secondary</label>
              <div className="flex gap-2 items-center">
                <input
                  type="color"
                  value={customColors.textSecondary}
                  onChange={(e) => handleCustomColorChange('textSecondary', e.target.value)}
                  className="w-16 h-12 border-4 border-[var(--border)] rounded-base cursor-pointer shadow-[4px_4px_0px_0px_var(--shadow)]"
                />
                <input
                  type="text"
                  value={customColors.textSecondary}
                  onChange={(e) => handleCustomColorChange('textSecondary', e.target.value)}
                  className="flex-1 px-3 py-2 border-4 border-[var(--border)] rounded-base bg-[var(--background)] text-[var(--text)] font-mono text-sm shadow-[4px_4px_0px_0px_var(--shadow)] focus:outline-none focus:translate-x-[2px] focus:translate-y-[2px] focus:shadow-[2px_2px_0px_0px_var(--shadow)] transition-all placeholder:text-[var(--text-secondary)]"
                  placeholder="#555555"
                />
              </div>
            </div>
          </div>

          {/* Apply Custom Theme Button */}
          <button
            onClick={applyCustomTheme}
            className="w-full px-6 py-3 bg-[var(--main)] text-[var(--background)] font-bold border-4 border-[var(--border)] rounded-base shadow-[4px_4px_0px_0px_var(--shadow)] hover:translate-x-[2px] hover:translate-y-[2px] hover:shadow-[2px_2px_0px_0px_var(--shadow)] transition-all"
          >
            Apply Custom Theme
          </button>
        </div>
      )}

      {/* Current Theme Preview */}
      <div className="mt-8 p-6 bg-[var(--foreground)] border-4 border-[var(--border)] rounded-base shadow-[8px_8px_0px_0px_var(--shadow)]">
        <h3 className="font-bold mb-4 text-lg text-[var(--text)]">Current Theme Preview</h3>
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          <div className="flex flex-col gap-2">
            <div
              className="h-16 border-4 border-[var(--border)] rounded-base shadow-[4px_4px_0px_0px_var(--shadow)]"
              style={{ backgroundColor: currentTheme.colors.main }}
            />
            <span className="text-xs font-bold text-[var(--text)]">Main</span>
          </div>
          <div className="flex flex-col gap-2">
            <div
              className="h-16 border-4 border-[var(--border)] rounded-base shadow-[4px_4px_0px_0px_var(--shadow)]"
              style={{ backgroundColor: currentTheme.colors.mainAccent }}
            />
            <span className="text-xs font-bold text-[var(--text)]">Accent</span>
          </div>
          <div className="flex flex-col gap-2">
            <div
              className="h-16 border-4 border-[var(--border)] rounded-base shadow-[4px_4px_0px_0px_var(--shadow)]"
              style={{ backgroundColor: currentTheme.colors.background }}
            />
            <span className="text-xs font-bold text-[var(--text)]">Background</span>
          </div>
          <div className="flex flex-col gap-2">
            <div
              className="h-16 border-4 border-[var(--border)] rounded-base shadow-[4px_4px_0px_0px_var(--shadow)]"
              style={{ backgroundColor: currentTheme.colors.foreground }}
            />
            <span className="text-xs font-bold text-[var(--text)]">Foreground</span>
          </div>
        </div>
      </div>
    </div>
  );
}
