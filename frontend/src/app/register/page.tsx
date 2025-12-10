'use client';

import { useState, useCallback, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/context/AuthContext';
import { registerUser } from '@/lib/api/auth';
import AuthCarousel from '@/components/AuthPage/AuthCarousel';
import RegisterWizard from '@/components/AuthPage/RegisterWizard';

export default function RegisterPage() {
  const [error, setError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const router = useRouter();
  const { user } = useAuth();

  // Redirect if already logged in
  useEffect(() => {
    if (user) {
      router.push('/');
    }
  }, [user, router]);

  const handleRegisterSubmit = useCallback(
    async (formData: any) => {
      setError(null);
      setIsLoading(true);

      try {
        await registerUser(formData);
        // Success - redirect to login with success message
        router.push('/login?registered=true');
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Registration failed');
      } finally {
        setIsLoading(false);
      }
    },
    [router]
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
                    Join Us
                  </h1>
                  <p className="mt-2 text-[var(--text)]/70 font-base">
                    Create your social network account
                  </p>
                </div>

                {/* Error Display */}
                {error && (
                  <div className="mb-6 p-4 bg-red-100 border-2 border-red-500 rounded-base">
                    <p className="text-sm font-base text-red-700">{error}</p>
                  </div>
                )}

                {/* Register Wizard */}
                <RegisterWizard
                  isLoading={isLoading}
                  onSubmit={handleRegisterSubmit}
                  onSwitchToLogin={() => router.push('/login')}
                />
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
