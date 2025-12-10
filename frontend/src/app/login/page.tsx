'use client';

import { useState, useCallback, useEffect } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { useAuth } from '@/context/AuthContext';
import { loginUser } from '@/lib/api/auth';
import AuthCarousel from '@/components/AuthPage/AuthCarousel';
import LoginForm from '@/components/AuthPage/LoginForm';

export default function LoginPage() {
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const router = useRouter();
  const searchParams = useSearchParams();
  const { checkSession, user } = useAuth();

  // Check for success message from registration
  useEffect(() => {
    if (searchParams.get('registered') === 'true') {
      setSuccess('Account created successfully! Please log in.');
    }
  }, [searchParams]);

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

  return (
    <div className="min-h-screen bg-background flex items-center justify-center p-4">
      <div className="w-full max-w-6xl flex items-center justify-center">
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
                  <h1 className="text-4xl font-heading text-[var(--text)]">
                    Welcome Back
                  </h1>
                  <p className="mt-2 text-[var(--text)]/70 font-base">
                    Sign in to your account
                  </p>
                </div>

                {/* Success Display */}
                {success && (
                  <div className="mb-6 p-4 bg-green-100 border-2 border-green-500 rounded-base">
                    <p className="text-sm font-base text-green-700">{success}</p>
                  </div>
                )}

                {/* Error Display */}
                {error && (
                  <div className="mb-6 p-4 bg-red-100 border-2 border-red-500 rounded-base">
                    <p className="text-sm font-base text-red-700">{error}</p>
                  </div>
                )}

                {/* Login Form */}
                <LoginForm
                  isLoading={isLoading}
                  onSubmit={handleLoginSubmit}
                  onSwitchToRegister={() => router.push('/register')}
                />
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}