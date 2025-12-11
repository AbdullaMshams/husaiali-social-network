'use client';

import { useEffect, useState } from 'react';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';

interface RegisterStep2Props {
  formData: any;
  errors: Record<string, string>;
  updateField: (field: string, value: any) => void;
  nicknameStatus: 'checking' | 'available' | 'taken' | null;
  setNicknameStatus: (status: 'checking' | 'available' | 'taken' | null) => void;
  disabled: boolean;
}

export default function RegisterStep2({
  formData,
  errors,
  updateField,
  nicknameStatus,
  setNicknameStatus,
  disabled,
}: RegisterStep2Props) {
  const [debounceTimer, setDebounceTimer] = useState<NodeJS.Timeout | null>(null);

  const suggestedNickname = `${formData.firstName.toLowerCase()}.${formData.lastName.toLowerCase()}`.replace(
    /\s+/g,
    ''
  );

  const handleNicknameChange = (value: string) => {
    updateField('nickname', value);

    // Clear previous timer
    if (debounceTimer) clearTimeout(debounceTimer);

    if (!value.trim()) {
      setNicknameStatus(null);
      return;
    }

    // Debounce nickname check
    setNicknameStatus('checking');
    const timer = setTimeout(async () => {
      try {
        const res = await fetch(
          `http://localhost:8082/api/users/check-nickname?nickname=${encodeURIComponent(value)}`,
          { method: 'GET' }
        );
        const data = await res.json();
        setNicknameStatus(data.available ? 'available' : 'taken');
      } catch (err) {
        console.error('Error checking nickname:', err);
        setNicknameStatus(null);
      }
    }, 300);

    setDebounceTimer(timer);
  };

  useEffect(() => {
    return () => {
      if (debounceTimer) clearTimeout(debounceTimer);
    };
  }, [debounceTimer]);

  return (
    <div className="space-y-5">
      <h2 className="text-2xl font-heading text-[var(--text)]">Choose Your Nickname</h2>
      <p className="text-sm text-[var(--text)]/70 font-base">Optional but makes you easier to find</p>

      {/* Nickname Input */}
      <div className="space-y-2">
        <Label htmlFor="nickname" className="font-heading text-[var(--text)]">
          Nickname <span className="text-xs text-[var(--text)]/60">(optional)</span>
        </Label>
        <div className="relative">
          <Input
            id="nickname"
            type="text"
            placeholder={suggestedNickname}
            value={formData.nickname}
            onChange={(e) => handleNicknameChange(e.target.value)}
            disabled={disabled}
            className={`border-2 rounded-base bg-[var(--background)] px-3 py-2 font-base focus:outline-none focus:ring-2 ${
              nicknameStatus === 'taken'
                ? 'border-red-500 focus:ring-red-500'
                : nicknameStatus === 'available'
                  ? 'border-green-500 focus:ring-green-500'
                  : 'border-[var(--border)] focus:ring-[var(--main)]'
            }`}
            aria-label="Nickname"
            aria-describedby={nicknameStatus ? 'nickname-status' : undefined}
          />
        </div>

        {/* Status Indicator */}
        {nicknameStatus && (
          <div
            id="nickname-status"
            className={`text-xs font-base flex items-center gap-2 ${
              nicknameStatus === 'checking'
                ? 'text-yellow-600'
                : nicknameStatus === 'available'
                  ? 'text-green-600'
                  : 'text-red-600'
            }`}
          >
            {nicknameStatus === 'checking' && (
              <>
                <span className="inline-block h-2 w-2 rounded-full bg-yellow-600 animate-pulse"></span>
                Checking availability...
              </>
            )}
            {nicknameStatus === 'available' && (
              <>
                <span className="text-lg">✓</span>
                Nickname available!
              </>
            )}
            {nicknameStatus === 'taken' && (
              <>
                <span className="text-lg">✗</span>
                Nickname already taken
              </>
            )}
          </div>
        )}

        {errors.nickname && (
          <p className="text-xs text-red-700 font-base font-bold mt-1">{errors.nickname}</p>
        )}
      </div>

      {/* Suggestion */}
      <div className="p-4 bg-[var(--secondary-background)] border-2 border-[var(--border)]/50 rounded-base">
        <p className="text-xs font-heading text-[var(--text)] mb-2">Suggestion:</p>
        <p className="text-sm font-base text-[var(--text)]/80">
          Use <span className="font-heading text-[var(--main)]">{suggestedNickname}</span> or create your own
        </p>
      </div>

      {/* Auto-generate Info */}
      <div className="p-4 bg-[var(--background)] border-2 border-[var(--border)]/30 rounded-base">
        <p className="text-xs font-base text-[var(--text)]/70">
          💡 If you skip this, we'll generate a unique nickname automatically based on your name.
        </p>
      </div>
    </div>
  );
}
