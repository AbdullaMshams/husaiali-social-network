// import Link from "next/link";

"use client";

import { useEffect } from 'react'; // 🔑 Import useEffect
import { useAuth } from '@/context/AuthContext';
import { useRouter } from 'next/navigation';
import { Button } from '@/components/ui/button'; 
import Link from 'next/link';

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
    <div className="min-h-screen flex flex-col items-center justify-center bg-gradient-to-br from-blue-500 to-purple-600 p-8">
      <main className="text-center text-white">
        <h1 className="text-6xl font-bold mb-4">Social Network</h1>
        <p className="text-2xl mb-8 opacity-90">Connect with friends and join groups!</p>

        <div className="flex gap-4 justify-center flex-wrap">
          <Link
            href="/groups"
            className="bg-white text-blue-600 px-8 py-4 rounded-lg font-bold text-lg hover:bg-blue-50 transition shadow-lg"
          >
            🏠 Go to Groups
          </Link>

          <Link
            href="/posts"
            className="bg-white text-purple-600 px-8 py-4 rounded-lg font-bold text-lg hover:bg-purple-50 transition shadow-lg"
          >
            📝 Go to Posts
          </Link>

          <a
            href="http://localhost:8082"
            target="_blank"
            rel="noopener noreferrer"
            className="bg-green-500 text-white px-8 py-4 rounded-lg font-bold text-lg hover:bg-green-600 transition shadow-lg"
          >
            🚀 Backend API
          </a>
        </div>

        <div className="mt-12 p-6 bg-white/10 backdrop-blur-sm rounded-lg">
          <h2 className="text-2xl font-bold mb-4">✅ Features</h2>
          <ul className="text-left space-y-2">
            <li>✨ Create and manage groups</li>
            <li>👥 Invite users to groups</li>
            <li>📩 Send and receive join requests</li>
            <li>💬 Real-time chat (WebSocket)</li>
            <li>🔐 User authentication</li>
          </ul>
        </div>

        <div className="flex items-center gap-4">
        <p>Current User Email: **{user.email}**</p>
        <Button onClick={logout} variant="reverse">
          Log Out
        </Button>
      </div>

        <p className="mt-8 text-sm opacity-75">
          Backend running on: <span className="font-mono bg-black/20 px-2 py-1 rounded">localhost:8082</span>
        </p>
      </main>
    </div>
  );
}