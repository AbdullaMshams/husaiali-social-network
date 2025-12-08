'use client';

import { useState } from 'react';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Button } from '@/components/ui/button';

interface LoginFormProps {
  isLoading: boolean;
  onSubmit: (credentials: { email: string; password: string }) => Promise<void>;
  onSwitchToRegister: () => void;
}

export default function LoginForm({ isLoading, onSubmit, onSwitchToRegister }: LoginFormProps) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [validationError, setValidationError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setValidationError(null);

    if (!email || !password) {
      setValidationError('Please fill in all fields');
      return;
    }

    if (!email.includes('@')) {
      setValidationError('Please enter a valid email');
      return;
    }

    await onSubmit({ email, password });
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-6">
      {/* Email Field */}
      <div className="space-y-2">
        <Label htmlFor="login-email" className="font-heading text-foreground">
          Email Address
        </Label>
        <Input
          id="login-email"
          type="email"
          placeholder="you@example.com"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          disabled={isLoading}
          className="border-2 border-border rounded-base bg-background px-4 py-3 font-base focus:outline-none focus:ring-2 focus:ring-main"
          aria-label="Email address"
        />
      </div>

      {/* Password Field */}
      <div className="space-y-2">
        <Label htmlFor="login-password" className="font-heading text-foreground">
          Password
        </Label>
        <Input
          id="login-password"
          type="password"
          placeholder="••••••••"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          disabled={isLoading}
          className="border-2 border-border rounded-base bg-background px-4 py-3 font-base focus:outline-none focus:ring-2 focus:ring-main"
          aria-label="Password"
        />
      </div>

      {/* Validation Error */}
      {validationError && (
        <div className="p-3 bg-red-100 border-2 border-red-500 rounded-base">
          <p className="text-sm font-base text-red-700">{validationError}</p>
        </div>
      )}

      {/* Sign In Button */}
      <button
        type="submit"
        disabled={isLoading}
        className="w-full px-6 py-3 bg-main text-main-foreground border-2 border-border rounded-base font-heading font-bold hover:translate-x-1 hover:translate-y-1 transition-transform shadow-[3px_3px_0px_0px_rgba(0,0,0,0.3)] hover:shadow-none disabled:opacity-50 disabled:cursor-not-allowed disabled:transform-none"
      >
        {isLoading ? 'Signing In...' : 'Sign In'}
      </button>

      {/* Register Link */}
      <div className="flex items-center justify-center gap-2 pt-4 border-t-2 border-border/30">
        <p className="text-sm font-base text-foreground/70">New user?</p>
        <button
          type="button"
          onClick={onSwitchToRegister}
          className="text-sm font-heading text-main hover:underline transition-colors"
        >
          Create Account
        </button>
      </div>
    </form>
  );
}
