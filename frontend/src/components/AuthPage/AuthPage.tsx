'use client';

import { useState, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/context/AuthContext';
import { loginUser, registerUser } from '@/lib/api/auth';
import AuthCarousel from './AuthCarousel';
import StepIndicator from './StepIndicator';
import LoginForm from './LoginForm';
import RegisterWizard from './RegisterWizard';

type AuthMode = 'login' | 'register';

export default function AuthPage() {
  const [mode, setMode] = useState<AuthMode>('login');
  const [error, setError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const router = useRouter();
  const { checkSession } = useAuth();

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
        // Success message and redirect to login
        setMode('login');
        setError(null);
        // Optional: show success toast
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Registration failed');
      } finally {
        setIsLoading(false);
      }
    },
    []
  );

  const toggleMode = () => {
    setMode(mode === 'login' ? 'register' : 'login');
    setError(null);
  };

  return (
    <div className="min-h-screen bg-background flex items-center justify-center p-4">
      <div className="w-full max-w-6xl flex items-center justify-center">
        {/* Combined Card: Carousel + Form inside one container */}
        <div className="w-full bg-secondary-background border-4 border-border rounded-base p-0 shadow-[8px_8px_0px_0px_rgba(0,0,0,0.3)] overflow-hidden">
          <div className="grid grid-cols-1 md:grid-cols-2">
            {/* Left: Carousel */}
            <div className="w-full h-64 md:h-[600px] bg-cover">
              <AuthCarousel />
            </div>

            {/* Right: Form */}
            <div className="w-full p-8 flex items-center justify-center">
              <div className="w-full max-w-md">
                {/* Header */}
                <div className="mb-6">
                  <h1 className="text-4xl font-heading text-foreground">
                    {mode === 'login' ? 'Welcome Back' : 'Join Us'}
                  </h1>
                  <p className="mt-2 text-foreground/70 font-base">
                    {mode === 'login'
                      ? 'Sign in to your account'
                      : 'Create your social network account'}
                  </p>
                </div>

                {/* Error Display */}
                {error && (
                  <div className="mb-6 p-4 bg-red-100 border-2 border-red-500 rounded-base">
                    <p className="text-sm font-base text-red-700">{error}</p>
                  </div>
                )}

                {/* Auth Content */}
                {mode === 'login' ? (
                  <LoginForm
                    isLoading={isLoading}
                    onSubmit={handleLoginSubmit}
                    onSwitchToRegister={toggleMode}
                  />
                ) : (
                  <RegisterWizard
                    isLoading={isLoading}
                    onSubmit={handleRegisterSubmit}
                    onSwitchToLogin={toggleMode}
                  />
                )}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
