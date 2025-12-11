'use client';

import { useState, useCallback, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/context/AuthContext';
import { loginUser, registerUser } from '@/lib/api/auth';
import LoginForm from './LoginForm';
import RegisterWizard from './RegisterWizard';

interface AuthBoxProps {
  initialMode: 'login' | 'register';
  onBack?: () => void;
}

export default function AuthBox({ initialMode, onBack }: AuthBoxProps) {
  const [mode, setMode] = useState<'login' | 'register'>(initialMode);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const router = useRouter();
  const { checkSession, user } = useAuth();

  // Redirect if already logged in
  useEffect(() => {
    if (user) {
      router.push('/');
    }
  }, [user, router]);

  const handleLoginSubmit = useCallback(
    async (credentials: { email: string; password: string }) => {
      setError(null);
      setIsLoading(true);

      try {
        await loginUser(credentials);
        await checkSession();
        router.push('/');
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Login failed');
      } finally {
        setIsLoading(false);
      }
    },
    [checkSession, router]
  );

  const handleRegisterSubmit = useCallback(
    async (formData: any) => {
      setError(null);
      setIsLoading(true);

      try {
        await registerUser(formData);
        setSuccess('Account created successfully! Please log in.');
        // Switch to login mode after successful registration
        setTimeout(() => {
          setMode('login');
          setSuccess(null);
        }, 2000);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Registration failed');
      } finally {
        setIsLoading(false);
      }
    },
    []
  );

  return (
    <div className="w-full bg-[var(--secondary-background)] border-4 border-[var(--border)] rounded-base p-6 md:p-8 shadow-[8px_8px_0px_0px_rgba(0,0,0,0.3)]">
      {/* Back Button */}
      {onBack && (
        <button
          onClick={onBack}
          className="mb-4 text-[var(--text)]/70 hover:text-[var(--text)] font-base underline"
        >
          ← Back
        </button>
      )}

      {/* Tabs */}
      <div className="flex gap-2 mb-6 border-b-4 border-[var(--border)]">
        <button
          onClick={() => {
            setMode('login');
            setError(null);
            setSuccess(null);
          }}
          className={`flex-1 px-4 py-3 font-heading font-bold transition-all ${
            mode === 'login'
              ? 'bg-[var(--main)] text-[var(--background)] border-4 border-[var(--border)] rounded-base shadow-[2px_2px_0px_0px_rgba(0,0,0,0.2)]'
              : 'text-[var(--text)]/70 hover:text-[var(--text)]'
          }`}
        >
          Login
        </button>
        <button
          onClick={() => {
            setMode('register');
            setError(null);
            setSuccess(null);
          }}
          className={`flex-1 px-4 py-3 font-heading font-bold transition-all ${
            mode === 'register'
              ? 'bg-[var(--main)] text-[var(--background)] border-4 border-[var(--border)] rounded-base shadow-[2px_2px_0px_0px_rgba(0,0,0,0.2)]'
              : 'text-[var(--text)]/70 hover:text-[var(--text)]'
          }`}
        >
          Register
        </button>
      </div>

      {/* Header */}
      <div className="mb-6">
        <h1 className="text-3xl font-heading text-[var(--text)]">
          {mode === 'login' ? 'Welcome Back' : 'Join Us'}
        </h1>
        <p className="mt-2 text-[var(--text)]/70 font-base">
          {mode === 'login' ? 'Sign in to your account' : 'Create your social network account'}
        </p>
      </div>

      {/* Success Display */}
      {success && (
        <div className="mb-6 p-4 bg-green-50 border-4 border-green-600 rounded-base shadow-[4px_4px_0px_0px_rgba(22,163,74,0.3)]">
          <p className="text-sm font-base text-green-800 font-bold">{success}</p>
        </div>
      )}

      {/* Error Display */}
      {error && (
        <div className="mb-6 p-4 bg-red-50 border-4 border-red-600 rounded-base shadow-[4px_4px_0px_0px_rgba(220,38,38,0.3)]">
          <p className="text-sm font-base text-red-800 font-bold">{error}</p>
        </div>
      )}

      {/* Form Content */}
      <div className="transition-all duration-300">
        {mode === 'login' ? (
          <LoginForm
            isLoading={isLoading}
            onSubmit={handleLoginSubmit}
          />
        ) : (
          <RegisterWizard
            isLoading={isLoading}
            onSubmit={handleRegisterSubmit}
          />
        )}
      </div>
    </div>
  );
}
