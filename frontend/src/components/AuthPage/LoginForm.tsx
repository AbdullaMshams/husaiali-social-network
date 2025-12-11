'use client';

import { useState } from 'react';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Button } from '@/components/ui/button';

interface LoginFormProps {
  isLoading: boolean;
  onSubmit: (credentials: { email: string; password: string }) => Promise<void>;
}

export default function LoginForm({ isLoading, onSubmit, onSwitchToRegister }: LoginFormProps) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [validationError, setValidationError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setValidationError(null);

    if (!email || !password) {
      setValidationError('Please fill in all fields to continue');
      return;
    }

    if (!email.trim()) {
      setValidationError('Please enter your email address');
      return;
    }

    if (!email.includes('@')) {
      setValidationError('Please enter a valid email address (e.g., name@example.com)');
      return;
    }

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      setValidationError('Email format is invalid. Please check and try again');
      return;
    }

    if (!password.trim()) {
      setValidationError('Please enter your password');
      return;
    }

    await onSubmit({ email, password });
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-6">
      {/* Email Field */}
      <div className="space-y-2">
        <Label htmlFor="login-email" className="font-heading text-[var(--text)]">
          Email Address
        </Label>
        <Input
          id="login-email"
          type="email"
          placeholder="you@example.com"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          disabled={isLoading}
          className="border-2 border-[var(--border)] rounded-base bg-[var(--background)] px-4 py-3 font-base focus:outline-none focus:ring-2 focus:ring-[var(--main)]"
          aria-label="Email address"
        />
      </div>

      {/* Password Field */}
      <div className="space-y-2">
        <Label htmlFor="login-password" className="font-heading text-[var(--text)]">
          Password
        </Label>
        <Input
          id="login-password"
          type="password"
          placeholder="••••••••"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          disabled={isLoading}
          className="border-2 border-[var(--border)] rounded-base bg-[var(--background)] px-4 py-3 font-base focus:outline-none focus:ring-2 focus:ring-[var(--main)]"
          aria-label="Password"
        />
      </div>

      {/* Validation Error */}
      {validationError && (
        <div className="p-4 bg-red-50 border-4 border-red-600 rounded-base shadow-[4px_4px_0px_0px_rgba(220,38,38,0.3)]">
          <p className="text-sm font-base text-red-800 font-bold">{validationError}</p>
        </div>
      )}

      {/* Sign In Button */}
      <button
        type="submit"
        disabled={isLoading}
        className="w-full px-6 py-3 bg-[var(--main)] text-[var(--background)] border-2 border-[var(--border)] rounded-base font-heading font-bold hover:translate-x-1 hover:translate-y-1 transition-transform shadow-[3px_3px_0px_0px_rgba(0,0,0,0.3)] hover:shadow-none disabled:opacity-50 disabled:cursor-not-allowed disabled:transform-none"
      >
        {isLoading ? 'Signing In...' : 'Sign In'}
      </button>
    </form>
  );
}
