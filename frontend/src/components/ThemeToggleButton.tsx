'use client';

import React, { useState } from 'react';
import { useTheme } from '@/contexts/ThemeContext';
import { Moon, Sun } from 'lucide-react';
import ThemeSwitcher from './ThemeSwitcher';

export default function ThemeToggleButton() {
  const [isOpen, setIsOpen] = useState(false);
  const { isDark } = useTheme();

  return (
    <>
      {/* Floating Theme Button */}
      <button
        onClick={() => setIsOpen(true)}
        className="fixed bottom-6 right-6 z-50 w-14 h-14 bg-[var(--main)] text-[var(--background)] font-bold border-4 border-[var(--border)] rounded-base shadow-[4px_4px_0px_0px_var(--shadow)] hover:translate-x-[2px] hover:translate-y-[2px] hover:shadow-[2px_2px_0px_0px_var(--shadow)] transition-all flex items-center justify-center"
        title="Theme Settings"
      >
        {isDark ? <Moon className="size-6" /> : <Sun className="size-6" />}
      </button>

      {/* Theme Dialog */}
      {isOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50">
          <div className="bg-[var(--background)] border-4 border-[var(--border)] rounded-base shadow-[8px_8px_0px_0px_var(--shadow)] max-w-5xl w-full mx-4 max-h-[90vh] overflow-y-auto">
            {/* Dialog Header */}
            <div className="sticky top-0 bg-[var(--foreground)] border-b-4 border-[var(--border)] p-4 flex items-center justify-between">
              <h2 className="text-2xl font-bold text-[var(--text)]">Theme Settings</h2>
              <button
                onClick={() => setIsOpen(false)}
                className="w-10 h-10 bg-[var(--main)] text-[var(--background)] font-bold border-4 border-[var(--border)] rounded-base shadow-[4px_4px_0px_0px_var(--shadow)] hover:translate-x-[2px] hover:translate-y-[2px] hover:shadow-[2px_2px_0px_0px_var(--shadow)] transition-all flex items-center justify-center"
              >
                <span className="text-xl leading-none">✕</span>
              </button>
            </div>

            {/* Dialog Content */}
            <div className="p-6">
              <ThemeSwitcher />
            </div>
          </div>
        </div>
      )}
    </>
  );
}
