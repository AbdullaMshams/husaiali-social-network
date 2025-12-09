'use client';

import React, { useEffect, useState } from 'react';
import { SidebarProvider, SidebarInset } from '@/components/ui/sidebar';
import AppSidebar from '@/components/AppSidebar';
import { Card, CardContent } from '@/components/ui/card';
import { getSessionUser, type SessionUser } from '@/lib/api/auth';
import ProtectedRoute from '@/components/ProtectedRoute';
import Link from 'next/link';

type Post = {
  id: number;
  user_id: number;
  content?: string;
  image_path?: string;
  visibility: 'public' | 'followers';
  created_at: string;
  user?: {
    id: number;
    first_name: string;
    last_name: string;
    nickname?: string;
    avatar?: string;
  };
};

const BACKEND = process.env.NEXT_PUBLIC_BACKEND_URL || 'http://localhost:8082';

export default function HomePage() {
  const [posts, setPosts] = useState<Post[]>([]);
  const [currentUser, setCurrentUser] = useState<SessionUser | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Load current user
  useEffect(() => {
    async function loadUser() {
      try {
        const user = await getSessionUser();
        setCurrentUser(user);
      } catch (err) {
        console.error('Not authenticated:', err);
      }
    }
    loadUser();
  }, []);

  // Load all posts feed
  useEffect(() => {
    async function loadFeed() {
      setError(null);
      try {
        const res = await fetch(`${BACKEND}/api/posts/feed?limit=50`, {
          method: 'GET',
          cache: 'no-store',
          credentials: 'include',
        });
        if (!res.ok) throw new Error(`Feed error: ${res.status}`);
        const data: Post[] = await res.json();
        setPosts(data);
      } catch (e: unknown) {
        const msg = e instanceof Error ? e.message : 'Failed to load feed';
        setError(msg);
      } finally {
        setLoading(false);
      }
    }
    loadFeed();
  }, []);

  return (
    <ProtectedRoute>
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
    <SidebarProvider>
      <AppSidebar />
      <SidebarInset>
        <div className="min-h-screen bg-background p-6">
          <div className="max-w-4xl mx-auto space-y-6">
            {/* Header */}
            <div className="flex items-center justify-between">
              <h1 className="text-4xl font-heading text-foreground">Home Feed</h1>
              {currentUser && (
                <Link href="/posts">
                  <button className="px-6 py-3 bg-main text-main-foreground border-2 border-border rounded-base font-heading hover:translate-x-1 hover:translate-y-1 transition-transform shadow-[3px_3px_0px_0px_rgba(0,0,0,0.3)] hover:shadow-none">
                    Create Post
                  </button>
                </Link>
              )}
            </div>

            {/* Loading State */}
            {loading && (
              <div className="flex items-center justify-center py-12">
                <div className="animate-spin rounded-full h-12 w-12 border-b-4 border-main"></div>
              </div>
            )}

            {/* Error State */}
            {error && (
              <div className="p-6 bg-red-100 border-4 border-red-500 rounded-base shadow-[4px_4px_0px_0px_rgba(220,38,38,0.3)]">
                <p className="text-red-700 font-base">{error}</p>
              </div>
            )}

            {/* Empty State */}
            {!loading && posts.length === 0 && !error && (
              <div className="p-12 text-center bg-secondary-background border-4 border-border rounded-base shadow-[4px_4px_0px_0px_rgba(0,0,0,0.2)]">
                <p className="text-foreground/60 font-base text-lg">No posts yet. Be the first to post!</p>
                {currentUser && (
                  <Link href="/posts">
                    <button className="mt-6 px-6 py-3 bg-main text-main-foreground border-2 border-border rounded-base font-heading hover:translate-x-1 hover:translate-y-1 transition-transform shadow-[3px_3px_0px_0px_rgba(0,0,0,0.3)] hover:shadow-none">
                      Create Your First Post
                    </button>
                  </Link>
                )}
              </div>
            )}

            {/* Posts Feed */}
            {!loading && posts.length > 0 && (
              <div className="space-y-6">
                {posts.map((post) => (
                  <Card
                    key={post.id}
                    className="border-4 border-border shadow-[6px_6px_0px_0px_rgba(0,0,0,0.2)] hover:shadow-[8px_8px_0px_0px_rgba(0,0,0,0.3)] hover:translate-x-0.5 hover:translate-y-0.5 transition-all"
                  >
                    <CardContent className="p-6 space-y-4">
                      {/* Post Header */}
                      <div className="flex items-center justify-between pb-4 border-b-2 border-border/30">
                        <div className="flex items-center gap-4">
                          {/* User Avatar */}
                          <div className="w-12 h-12 bg-main rounded-base border-2 border-border flex items-center justify-center font-heading font-bold text-main-foreground shadow-[2px_2px_0px_0px_rgba(0,0,0,0.2)]">
                            {post.user?.first_name?.[0]}
                            {post.user?.last_name?.[0]}
                          </div>
                          {/* User Info */}
                          <div>
                            <p className="font-heading text-foreground">
                              {post.user?.first_name} {post.user?.last_name}
                            </p>
                            <p className="text-xs font-base text-foreground/60">
                              @{post.user?.nickname || `user_${post.user_id}`}
                            </p>
                          </div>
                        </div>
                        {/* Visibility Badge */}
                        <span
                          className={`px-3 py-1 rounded-base border-2 border-border text-xs font-heading ${
                            post.visibility === 'public'
                              ? 'bg-green-100 text-green-700'
                              : 'bg-yellow-100 text-yellow-700'
                          }`}
                        >
                          {post.visibility === 'public' ? '🌍 Public' : '👥 Followers'}
                        </span>
                      </div>

                      {/* Post Content */}
                      {post.content && (
                        <p className="font-base text-foreground whitespace-pre-wrap text-base leading-relaxed">
                          {post.content}
                        </p>
                      )}

                      {/* Post Image */}
                      {post.image_path && (
                        <div className="rounded-base border-2 border-border overflow-hidden shadow-[3px_3px_0px_0px_rgba(0,0,0,0.1)]">
                          <img
                            src={`${BACKEND}${post.image_path}`}
                            alt="post content"
                            className="w-full object-contain max-h-96 bg-secondary-background"
                          />
                        </div>
                      )}

                      {/* Post Footer */}
                      <div className="pt-4 border-t-2 border-border/30 flex items-center justify-between text-xs text-foreground/60 font-base">
                        <time>
                          {new Date(post.created_at).toLocaleDateString('en-US', {
                            year: 'numeric',
                            month: 'short',
                            day: 'numeric',
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                        </time>
                        <button className="px-3 py-1 border-2 border-border rounded-base hover:bg-main hover:text-main-foreground transition-colors font-heading">
                          Like
                        </button>
                      </div>
                    </CardContent>
                  </Card>
                ))}
              </div>
            )}
          </div>
        </div>
      </SidebarInset>
    </SidebarProvider>
      </main>
    </div>
    </ProtectedRoute>
  );
}