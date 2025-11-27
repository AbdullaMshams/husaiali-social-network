'use client';

import React, { useEffect, useState } from 'react';
import { getSessionUser, type SessionUser } from '@/lib/api/auth';

type Post = {
  id: number;
  user_id: number;
  content?: string;
  image_path?: string;
  visibility: 'public' | 'followers';
  created_at: string;
};

const BACKEND = process.env.NEXT_PUBLIC_BACKEND_URL || 'http://localhost:8082';

export default function PostsPage() {
  const [content, setContent] = useState('');
  const [visibility, setVisibility] = useState<'public' | 'followers'>('public');
  const [image, setImage] = useState<File | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [posts, setPosts] = useState<Post[]>([]);
  const [currentUser, setCurrentUser] = useState<SessionUser | null>(null);
  const [isLoadingUser, setIsLoadingUser] = useState(true);

  // Load current user
  useEffect(() => {
    async function loadUser() {
      try {
        const user = await getSessionUser();
        setCurrentUser(user);
      } catch (err) {
        console.error('Not authenticated:', err);
      } finally {
        setIsLoadingUser(false);
      }
    }
    loadUser();
  }, []);

  async function loadFeed() {
    setError(null);
    try {
      const res = await fetch(`${BACKEND}/api/posts/feed?limit=20`, {
        method: "GET",
        cache: "no-store",
        credentials: "include",
      });
      if (!res.ok) throw new Error(`Feed error: ${res.status}`);
      const data: Post[] = await res.json();
      setPosts(data);
    } catch (e: unknown) {
      const msg = e instanceof Error ? e.message : "Failed to load feed";
      setError(msg);
    }
  }

  useEffect(() => {
    if (!isLoadingUser && currentUser) {
      loadFeed();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isLoadingUser, currentUser]);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!content.trim() && !image) {
      setError('Please add some content or an image');
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const form = new FormData();
      form.append("content", content);
      form.append("visibility", visibility);
      if (image) form.append("image", image);

      const res = await fetch(`${BACKEND}/api/posts`, {
        method: "POST",
        body: form,
        credentials: "include",
      });
      if (!res.ok) throw new Error(`Create error: ${res.status}`);
      const created: Post = await res.json();
      setPosts((prev) => [created, ...prev]);
      setContent("");
      setImage(null);
      setVisibility("public");
    } catch (e: unknown) {
      const msg = e instanceof Error ? e.message : "Failed to create post";
      setError(msg);
    } finally {
      setLoading(false);
    }
  }

  if (isLoadingUser) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background">
        <div className="animate-spin rounded-full h-12 w-12 border-b-4 border-border"></div>
      </div>
    );
  }

  if (!currentUser) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background p-4">
        <div className="max-w-md w-full p-8 bg-secondary-background border-4 border-border rounded-base shadow-[8px_8px_0px_0px_rgba(0,0,0,1)]">
          <h1 className="text-3xl font-heading text-foreground mb-4">Posts</h1>
          <p className="text-foreground/80 font-base mb-6">
            You need to be logged in to view and create posts.
          </p>
          <a
            href="/login"
            className="inline-block px-6 py-3 bg-main text-main-foreground border-2 border-border rounded-base font-heading hover:translate-x-1 hover:translate-y-1 transition-transform shadow-[3px_3px_0px_0px_rgba(0,0,0,0.3)] hover:shadow-none"
          >
            Go to Login
          </a>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background p-6">
      <div className="max-w-4xl mx-auto space-y-6">
        {/* Header */}
        <div className="flex items-center justify-between">
          <h1 className="text-4xl font-heading text-foreground">Posts</h1>
          <div className="flex items-center gap-3">
            <span className="text-sm font-base text-foreground/60">
              {currentUser.nickname || currentUser.email}
            </span>
            <button
              onClick={loadFeed}
              className="px-4 py-2 bg-background border-2 border-border rounded-base font-heading text-sm hover:translate-x-1 hover:translate-y-1 transition-transform shadow-[2px_2px_0px_0px_rgba(0,0,0,0.2)] hover:shadow-none"
            >
              Reload
            </button>
          </div>
        </div>

        {/* Create Post Form */}
        <form
          onSubmit={onSubmit}
          className="p-6 bg-secondary-background border-4 border-border rounded-base shadow-[6px_6px_0px_0px_rgba(0,0,0,0.3)]"
        >
          <h3 className="text-2xl font-heading text-foreground mb-4">Create a Post</h3>
          <div className="space-y-4">
            <textarea
              value={content}
              onChange={(e) => setContent(e.target.value)}
              placeholder="What's on your mind?"
              rows={4}
              className="w-full px-4 py-3 bg-background text-foreground border-2 border-border rounded-base font-base focus:outline-none focus:ring-2 focus:ring-ring resize-none"
            />

            <div className="flex gap-4 items-center">
              <label className="flex items-center gap-2 font-base text-foreground">
                <span className="font-heading">Visibility:</span>
                <select
                  value={visibility}
                  onChange={(e) => setVisibility(e.target.value as 'public' | 'followers')}
                  className="px-3 py-2 bg-background border-2 border-border rounded-base font-base focus:outline-none focus:ring-2 focus:ring-ring"
                >
                  <option value="public">Public</option>
                  <option value="followers">Followers</option>
                </select>
              </label>
            </div>

            <div>
              <label className="inline-block px-4 py-2 bg-background border-2 border-border rounded-base font-heading cursor-pointer hover:translate-x-1 hover:translate-y-1 transition-transform shadow-[2px_2px_0px_0px_rgba(0,0,0,0.2)] hover:shadow-none">
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/gif"
                  onChange={(e) => setImage(e.target.files?.[0] || null)}
                  className="hidden"
                />
                {image ? `📷 ${image.name}` : '📷 Add Image'}
              </label>
              {image && (
                <button
                  type="button"
                  onClick={() => setImage(null)}
                  className="ml-3 text-sm font-base text-foreground/60 hover:text-foreground underline"
                >
                  Remove
                </button>
              )}
            </div>

            <div className="flex gap-3">
              <button
                type="submit"
                disabled={loading || (!content.trim() && !image)}
                className="px-6 py-3 bg-main text-main-foreground border-2 border-border rounded-base font-heading hover:translate-x-1 hover:translate-y-1 transition-transform shadow-[3px_3px_0px_0px_rgba(0,0,0,0.3)] hover:shadow-none disabled:opacity-50 disabled:cursor-not-allowed disabled:transform-none"
              >
                {loading ? 'Posting...' : 'Post'}
              </button>
              {error && (
                <div className="flex-1 flex items-center px-4 py-2 bg-red-100 border-2 border-red-500 rounded-base">
                  <span className="text-sm font-base text-red-700">{error}</span>
                </div>
              )}
            </div>
          </div>
        </form>

        {/* Feed */}
        <div>
          <h3 className="text-2xl font-heading text-foreground mb-4">Feed</h3>
          {posts.length === 0 ? (
            <div className="p-8 text-center bg-secondary-background border-2 border-border rounded-base">
              <p className="text-foreground/60 font-base">No posts yet. Be the first to post!</p>
            </div>
          ) : (
            <div className="space-y-4">
              {posts.map((p) => (
                <div
                  key={p.id}
                  className="p-6 bg-secondary-background border-4 border-border rounded-base shadow-[4px_4px_0px_0px_rgba(0,0,0,0.2)] hover:shadow-[6px_6px_0px_0px_rgba(0,0,0,0.3)] hover:translate-x-0.5 hover:translate-y-0.5 transition-all"
                >
                  {/* Post Header */}
                  <div className="flex items-center justify-between mb-3 pb-3 border-b-2 border-border/30">
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 bg-main rounded-base border-2 border-border flex items-center justify-center">
                        <span className="text-main-foreground font-heading">
                          {p.user_id}
                        </span>
                      </div>
                      <div>
                        <p className="font-heading text-foreground">User #{p.user_id}</p>
                        <p className="text-xs font-base text-foreground/60">
                          {new Date(p.created_at).toLocaleString()}
                        </p>
                      </div>
                    </div>
                    <span className={`px-3 py-1 rounded-base border-2 border-border text-xs font-heading ${
                      p.visibility === 'public'
                        ? 'bg-green-100 text-green-700'
                        : 'bg-yellow-100 text-yellow-700'
                    }`}>
                      {p.visibility === 'public' ? '🌍 Public' : '👥 Followers'}
                    </span>
                  </div>

                  {/* Post Content */}
                  {p.content && (
                    <p className="font-base text-foreground whitespace-pre-wrap mb-4">{p.content}</p>
                  )}

                  {/* Post Image */}
                  {p.image_path && (
                    <div className="rounded-base border-2 border-border overflow-hidden">
                      <img
                        src={`${BACKEND}${p.image_path}`}
                        alt="post image"
                        className="w-full object-contain max-h-96"
                      />
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
