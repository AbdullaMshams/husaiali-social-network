'use client';

import ThemeSwitcher from '@/components/ThemeSwitcher';
import Link from 'next/link';

export default function ThemeSettingsPage() {
  return (
    <div className="min-h-screen bg-[var(--background)]">
      {/* Header */}
      <div className="border-b-4 border-[var(--border)] bg-[var(--foreground)] p-4">
        <div className="max-w-7xl mx-auto flex items-center gap-4">
          <Link
            href="/home"
            className="px-4 py-2 bg-[var(--main)] text-[var(--background)] font-bold border-4 border-[var(--border)] shadow-[4px_4px_0px_0px_var(--shadow)] hover:translate-x-[2px] hover:translate-y-[2px] hover:shadow-[2px_2px_0px_0px_var(--shadow)] transition-all"
          >
            Back to Home
          </Link>
          <h1 className="text-2xl font-bold text-[var(--text)]">Theme Settings</h1>
        </div>
      </div>

      {/* Content */}
      <div className="max-w-7xl mx-auto py-8">
        <ThemeSwitcher />
      </div>
    </div>
  );
}
