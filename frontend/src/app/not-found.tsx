'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { Button } from '@/components/ui/button';

export default function NotFound() {
  const router = useRouter();

  // Redirect to home page immediately
  useEffect(() => {
    router.replace('/');
  }, [router]);

  return (
    <div className="min-h-screen flex items-center justify-center bg-background p-4">
      <div className="text-center max-w-md">
        <div className="animate-spin rounded-full h-12 w-12 border-b-4 border-foreground mx-auto mb-4"></div>
        <p className="text-[var(--text)]/70 font-base">Redirecting...</p>
      </div>
    </div>
  );
}

