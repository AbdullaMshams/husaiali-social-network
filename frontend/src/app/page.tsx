// frontend/src/app/page.tsx

"use client";

import { useEffect } from 'react'; // 🔑 Import useEffect
import { useAuth } from '@/context/AuthContext';
import { useRouter } from 'next/navigation';
import { Button } from '@/components/ui/button'; 

export default function HomePage() {
  const { user, isLoading, logout } = useAuth();
  const router = useRouter();

  // 🔑 FIX: Move the redirection logic into useEffect
  useEffect(() => {
    // This check only runs AFTER the component has finished rendering
    if (!isLoading && !user) {
      router.push('/login');
    }
  }, [isLoading, user, router]); 
  // Dependencies: Rerun this effect ONLY when isLoading or user changes.

  // 1. Handle Loading State
  if (isLoading) {
    return <div className="flex min-h-screen items-center justify-center">Checking session...</div>;
  }

  // 2. Handle Unauthenticated State (Stop rendering if not logged in, but let useEffect handle the redirect)
  if (!user) {
    // Return null to render nothing while useEffect handles the push
    return null; 
  }

  // 3. Handle Authenticated State (Protected Content)
  return (
    <div className="p-8 max-w-2xl mx-auto">
      <h1 className="text-3xl font-bold mb-4">Welcome back, {user.firstName}!</h1>
      <p className="text-gray-600 mb-6">
        This is the main feed. Your team members can now start building features that trust your authentication work.
      </p>
      
      <div className="flex items-center gap-4">
        <p>Current User Email: **{user.email}**</p>
        <Button onClick={logout} variant="reverse">
          Log Out
        </Button>
      </div>
    </div>
  );
}