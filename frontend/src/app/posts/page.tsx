'use client';

import React, { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/context/AuthContext';
import ProtectedRoute from '@/components/ProtectedRoute';
import { getUserChats, getPrivateChats, type ChatGroup, type PrivateChat } from '@/services/chatService';

type Visibility = 'public' | 'followers' | 'private';

type Post = {
  id: number;
  user_id: number;
  content?: string;
  image_path?: string;
  visibility: Visibility;
  created_at: string;
  likes_count?: number;
  dislikes_count?: number;
  viewer_reaction?: "like" | "dislike" | "";
};

type Comment = {
  id: number;
  post_id: number;
  user_id: number;
  content: string;
  created_at: string;
  author_first_name?: string;
  author_last_name?: string;
};

// Combined chat type for unified display
type CombinedChat = (ChatGroup & { chatType: 'group' }) | (PrivateChat & { chatType: 'private', id: number, title: string });

const BACKEND = process.env.NEXT_PUBLIC_BACKEND_URL || 'http://localhost:8082';

export default function PostsPage() {
  const router = useRouter();
  const [content, setContent] = useState('');
  const [visibility, setVisibility] = useState<Visibility>('public');
  const [image, setImage] = useState<File | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [posts, setPosts] = useState<Post[]>([]);
  const [commentsByPost, setCommentsByPost] = useState<Record<number, Comment[]>>({});
  const [commentInputs, setCommentInputs] = useState<Record<number, string>>({});
  const [expandedPosts, setExpandedPosts] = useState<Record<number, boolean>>({});
  const { user, isLoading } = useAuth();
  const currentUserId = user?.id;

  // Followers data for private post selection
  type Follower = {
    id: number;
    first_name?: string;
    last_name?: string;
    nickname?: string;
  };

  const [followers, setFollowers] = useState<Follower[]>([]);
  const [allowedFollowerIds, setAllowedFollowerIds] = useState<number[]>([]);

  // Recent chats state
  const [recentChats, setRecentChats] = useState<CombinedChat[]>([]);
  const [loadingChats, setLoadingChats] = useState(false);

  async function loadFollowers() {
    if (!currentUserId) return;
    try {
      const res = await fetch(`${BACKEND}/api/users/${currentUserId}/followers`, {
        method: 'GET',
        credentials: 'include',
      });
      if (!res.ok) return;
      const data = await res.json();
      setFollowers(data || []);
    } catch (err) {
      console.error('Failed to load followers for private posts:', err);
    }
  }

  async function reactToPost(postId: number, reaction: "like" | "dislike" | "none") {
    // Optimistic update: adjust counts and viewer_reaction immediately
    setPosts((prev) =>
      prev.map((p) => {
        if (p.id !== postId) return p;

        let likes = p.likes_count ?? 0;
        let dislikes = p.dislikes_count ?? 0;
        const prevReaction = p.viewer_reaction ?? "";

        // remove previous reaction
        if (prevReaction === "like") likes -= 1;
        if (prevReaction === "dislike") dislikes -= 1;

        // apply new reaction
        let nextReaction: Post["viewer_reaction"] = "";
        if (reaction === "like") {
          likes += 1;
          nextReaction = "like";
        } else if (reaction === "dislike") {
          dislikes += 1;
          nextReaction = "dislike";
        }

        return {
          ...p,
          likes_count: likes,
          dislikes_count: dislikes,
          viewer_reaction: nextReaction,
        };
      })
    );

    try {
      setError(null);
      const res = await fetch(`${BACKEND}/api/posts/${postId}/reactions`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ reaction }),
      });
      if (!res.ok) throw new Error(`Reaction error: ${res.status}`);
      // Optionally sync with server response here if needed
      // const updated: Post = await res.json();
      // setPosts((prev) => prev.map((p) => (p.id === postId ? { ...p, ...updated } : p)));
    } catch (e: unknown) {
      const msg = e instanceof Error ? e.message : "Failed to update reaction";
      setError(msg);
      // Optionally: reload feed or revert optimistic update on error
      // void loadFeed();
    }
  }

  async function loadRecentChats() {
    try {
      setLoadingChats(true);
      const [groupData, privateData] = await Promise.all([
        getUserChats(),
        getPrivateChats()
      ]);

      // Combine and sort by last message time
      const combined: CombinedChat[] = [
        ...groupData.map(chat => ({ ...chat, chatType: 'group' as const })),
        ...privateData.map(chat => ({
          ...chat,
          chatType: 'private' as const,
          id: chat.user_id,
          title: chat.nickname || `${chat.first_name} ${chat.last_name}`,
        })),
      ];

      // Sort by last_message_time (most recent first) and limit to 5
      const sorted = combined
        .sort((a, b) => {
          const timeA = a.last_message_time ? new Date(a.last_message_time).getTime() : 0;
          const timeB = b.last_message_time ? new Date(b.last_message_time).getTime() : 0;
          return timeB - timeA;
        })
        .slice(0, 5);

      setRecentChats(sorted);
    } catch (err) {
      console.error('Failed to load recent chats:', err);
    } finally {
      setLoadingChats(false);
    }
  }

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
    // Reset per-post state when reloading feed (ensures collapsed on refresh)
    setExpandedPosts({});
    setCommentsByPost({});
    setCommentInputs({});
    } catch (e: unknown) {
      const msg = e instanceof Error ? e.message : "Failed to load feed";
      setError(msg);
    }
  }

  async function loadComments(postId: number) {
    try {
      const res = await fetch(`${BACKEND}/api/posts/${postId}/comments?limit=20`, {
        method: "GET",
        cache: "no-store",
        credentials: "include",
      });
      if (!res.ok) throw new Error(`Comments error: ${res.status}`);
  const data: Comment[] = await res.json();
      setCommentsByPost((prev) => ({ ...prev, [postId]: data }));
    } catch (e: unknown) {
      // For now, just surface as a generic error
      const msg = e instanceof Error ? e.message : "Failed to load comments";
      setError(msg);
    }
  }

  async function submitComment(postId: number) {
    const content = commentInputs[postId]?.trim();
    if (!content) return;

    try {
      const res = await fetch(`${BACKEND}/api/posts/${postId}/comments`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ content }),
        credentials: "include",
      });
      if (!res.ok) throw new Error(`Comment error: ${res.status}`);
      const created: Comment = await res.json();
      setCommentsByPost((prev) => ({
        ...prev,
        [postId]: [created, ...(prev[postId] || [])],
      }));
      setCommentInputs((prev) => ({ ...prev, [postId]: "" }));
    } catch (e: unknown) {
      const msg = e instanceof Error ? e.message : "Failed to add comment";
      setError(msg);
    }
  }

  useEffect(() => {
    if (!isLoading && user) {
      void loadFeed();
      void loadRecentChats();
      void loadFollowers();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isLoading, user]);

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

      // For private posts, include the allow-list as a comma-separated string
      if (visibility === 'private' && allowedFollowerIds.length > 0) {
        form.append('allowed_followers', allowedFollowerIds.join(','));
      }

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
  setAllowedFollowerIds([]);
    } catch (e: unknown) {
      const msg = e instanceof Error ? e.message : "Failed to create post";
      setError(msg);
    } finally {
      setLoading(false);
    }
  }

  return (
    <ProtectedRoute>
      {isLoading ? (
        <div className="min-h-screen flex items-center justify-center bg-background">
          <div className="animate-spin rounded-full h-12 w-12 border-b-4 border-border"></div>
        </div>
      ) : !user ? (
        <div className="min-h-screen flex items-center justify-center bg-background p-4">
        <div className="max-w-md w-full p-8 bg-[var(--foreground)] border-4 border-border rounded-base shadow-[8px_8px_0px_0px_rgba(0,0,0,1)]">
          <h1 className="text-3xl font-heading text-[var(--text)] mb-4">Posts</h1>
          <p className="text-[var(--text-secondary)] font-base mb-6">
            You need to be logged in to view and create posts.
          </p>
          <a
            href="/login"
            className="inline-block px-6 py-3 bg-main text-[var(--background)] border-2 border-border rounded-base font-heading hover:translate-x-1 hover:translate-y-1 transition-transform shadow-[3px_3px_0px_0px_rgba(0,0,0,0.3)] hover:shadow-none"
          >
            Go to Login
          </a>
        </div>
      </div>
      ) : (
        <div className="min-h-screen bg-background p-6">
      {/* Recent Chats Card - Fixed Top Right */}
      <div className="fixed top-6 right-6 w-80 z-10">
        <div className="bg-[var(--foreground)] border-4 border-border rounded-base shadow-[6px_6px_0px_0px_rgba(0,0,0,0.3)] p-4">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-xl font-heading text-[var(--text)]">Recent Chats</h2>
            <button
              onClick={() => router.push('/chats')}
              className="text-xs font-base text-[var(--text-secondary)] hover:text-[var(--text)] underline"
            >
              View All
            </button>
          </div>

          {loadingChats ? (
            <div className="flex justify-center p-4">
              <div className="animate-spin rounded-full h-6 w-6 border-b-2 border-border"></div>
            </div>
          ) : recentChats.length === 0 ? (
            <p className="text-[var(--text-secondary)] text-center p-4 font-base text-sm">
              No recent chats
            </p>
          ) : (
            <div className="space-y-2">
              {recentChats.map((chat) => (
                <button
                  key={chat.id}
                  onClick={() => router.push('/chats')}
                  className="w-full flex items-center gap-3 p-3 bg-background border-2 border-border rounded-base hover:translate-x-1 hover:translate-y-1 transition-all shadow-[3px_3px_0px_0px_rgba(0,0,0,0.2)] hover:shadow-none"
                >
                  {/* Chat Avatar */}
                  <div className="w-10 h-10 rounded-base border-2 border-border/50 overflow-hidden flex-shrink-0">
                    {chat.chatType === 'group' && chat.cover_image ? (
                      <img
                        src={`http://localhost:8082${chat.cover_image}`}
                        alt={chat.title}
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <div className="w-full h-full bg-gradient-to-br from-cyan-400 to-blue-500 flex items-center justify-center">
                        <span className="text-white font-heading text-sm">
                          {chat.title.charAt(0).toUpperCase()}
                        </span>
                      </div>
                    )}
                  </div>

                  {/* Chat Info */}
                  <div className="flex-1 min-w-0 text-left">
                    <h3 className="font-heading text-sm text-[var(--text)] truncate">
                      {chat.title}
                    </h3>
                    <p className="text-xs font-base text-[var(--text-secondary)] truncate">
                      {chat.last_message || 'No messages'}
                    </p>
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

          <div className="max-w-4xl mx-auto space-y-6">
        {/* Header */}
        <div className="flex items-center justify-between">
          <h1 className="text-4xl font-heading text-[var(--text)]">Posts</h1>
          <div className="flex items-center gap-3">
            <span className="text-sm font-base text-[var(--text-secondary)]">
              {user?.email || user?.firstName}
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
          className="p-6 bg-[var(--foreground)] border-4 border-border rounded-base shadow-[6px_6px_0px_0px_rgba(0,0,0,0.3)]"
        >
          <h3 className="text-2xl font-heading text-[var(--text)] mb-4">Create a Post</h3>
          <div className="space-y-4">
            <textarea
              value={content}
              onChange={(e) => setContent(e.target.value)}
              placeholder="What's on your mind?"
              rows={4}
              className="w-full px-4 py-3 bg-background text-[var(--text)] border-2 border-border rounded-base font-base focus:outline-none focus:ring-2 focus:ring-ring resize-none"
            />

            <div className="flex gap-4 items-center">
              <label className="flex items-center gap-2 font-base text-[var(--text)]">
                <span className="font-heading">Visibility:</span>
                <select
                  value={visibility}
                  onChange={(e) => {
                    const v = e.target.value as Visibility;
                    setVisibility(v);
                    if (v !== 'private') {
                      setAllowedFollowerIds([]);
                    }
                  }}
                  className="px-3 py-2 bg-background border-2 border-border rounded-base font-base focus:outline-none focus:ring-2 focus:ring-ring"
                >
                  <option value="public">Public</option>
                  <option value="followers">Followers</option>
                  <option value="private">Private (selected followers)</option>
                </select>
              </label>
            </div>

            {visibility === 'private' && (
              <div className="space-y-2">
                <p className="font-heading text-sm text-[var(--text)]">
                  Choose which followers can see this post:
                </p>
                <div className="max-h-40 overflow-y-auto border-2 border-border rounded-base bg-background p-2">
                  {followers.length === 0 ? (
                    <p className="text-xs font-base text-[var(--text-secondary)]">
                      You have no followers yet.
                    </p>
                  ) : (
                    <ul className="space-y-1">
                      {followers.map((f) => {
                        const label =
                          f.nickname || `${f.first_name ?? ''} ${f.last_name ?? ''}`.trim() ||
                          `User ${f.id}`;
                        const checked = allowedFollowerIds.includes(f.id);
                        return (
                          <li key={f.id}>
                            <label className="flex items-center gap-2 text-sm font-base text-[var(--text-secondary)]">
                              <input
                                type="checkbox"
                                checked={checked}
                                onChange={(e) => {
                                  setAllowedFollowerIds((prev) =>
                                    e.target.checked
                                      ? [...prev, f.id]
                                      : prev.filter((id) => id !== f.id)
                                  );
                                }}
                              />
                              <span>{label}</span>
                            </label>
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </div>
              </div>
            )}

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
                  className="ml-3 text-sm font-base text-[var(--text-secondary)] hover:text-[var(--text)] underline"
                >
                  Remove
                </button>
              )}
            </div>

            <div className="flex gap-3">
              <button
                type="submit"
                disabled={loading || (!content.trim() && !image)}
                className="px-6 py-3 bg-main text-[var(--background)] border-2 border-border rounded-base font-heading hover:translate-x-1 hover:translate-y-1 transition-transform shadow-[3px_3px_0px_0px_rgba(0,0,0,0.3)] hover:shadow-none disabled:opacity-50 disabled:cursor-not-allowed disabled:transform-none"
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

      <h3>Feed</h3>
      {posts.length === 0 ? (
        <p>No posts yet.</p>
      ) : (
        <ul style={{ listStyle: "none", padding: 0, display: "flex", flexDirection: "column", gap: 12 }}>
          {posts.map((p) => {
            const isExpanded = expandedPosts[p.id] ?? false;
            const comments = commentsByPost[p.id] || [];
            const commentValue = commentInputs[p.id] || "";
  const isOwner = currentUserId === p.user_id;

            return (
              <li key={p.id} style={{ border: "1px solid #eee", borderRadius: 8, padding: 12 }}>
                <div style={{ fontSize: 12, color: "#666", marginBottom: 4 }}>
                  Post #{p.id} • {`User ${p.user_id}`} • {new Date(p.created_at).toLocaleString()} • {p.visibility}
                </div>
                {p.content ? <p style={{ whiteSpace: "pre-wrap", marginBottom: 8 }}>{p.content}</p> : null}
                {p.image_path ? (
                  <div style={{ marginBottom: 8 }}>
                    <img
                      src={`${BACKEND}${p.image_path}`}
                      alt="post image"
                      style={{ maxWidth: "100%", borderRadius: 8, border: "1px solid #ddd" }}
                    />
                  </div>
                ) : null}

                {/* Reactions */}
                <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 8 }}>
                  <button
                    type="button"
                    onClick={() =>
                      void reactToPost(
                        p.id,
                        p.viewer_reaction === "like" ? "none" : "like",
                      )
                    }
                    style={{
                      fontSize: 12,
                      padding: "4px 8px",
                      borderRadius: 4,
                      border: "1px solid #d1d5db",
                      background: p.viewer_reaction === "like" ? "#dcfce7" : "#f9fafb",
                      cursor: "pointer",
                    }}
                  >
                    👍 {p.likes_count ?? 0}
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      void reactToPost(
                        p.id,
                        p.viewer_reaction === "dislike" ? "none" : "dislike",
                      )
                    }
                    style={{
                      fontSize: 12,
                      padding: "4px 8px",
                      borderRadius: 4,
                      border: "1px solid #d1d5db",
                      background: p.viewer_reaction === "dislike" ? "#fee2e2" : "#f9fafb",
                      cursor: "pointer",
                    }}
                  >
                    👎 {p.dislikes_count ?? 0}
                  </button>
                </div>

                {isOwner && (
                  <button
                    type="button"
                    onClick={async () => {
                      try {
                        const res = await fetch(`${BACKEND}/api/posts/${p.id}`, {
                          method: "DELETE",
                          credentials: "include",
                        });
                        if (!res.ok && res.status !== 204) {
                          throw new Error(`Delete error: ${res.status}`);
                        }
                        setPosts((prev) => prev.filter((post) => post.id !== p.id));
                      } catch (e: unknown) {
                        const msg = e instanceof Error ? e.message : "Failed to delete post";
                        setError(msg);
                      }
                    }}
                    style={{
                      fontSize: 12,
                      padding: "4px 8px",
                      borderRadius: 4,
                      border: "1px solid #fca5a5",
                      background: "#fef2f2",
                      color: "#b91c1c",
                      cursor: "pointer",
                      marginBottom: 8,
                      marginLeft: 8,
                    }}
                  >
                    Delete post
                  </button>
                )}

                {/* Comments toggle */}
                <button
                  type="button"
                  onClick={() => {
                    setExpandedPosts((prev) => ({ ...prev, [p.id]: !isExpanded }));
                    if (!isExpanded && !commentsByPost[p.id]) {
                      void loadComments(p.id);
                    }
                  }}
                  style={{
                    fontSize: 12,
                    padding: "4px 8px",
                    borderRadius: 4,
                    border: "1px solid #ddd",
                    background: "#f9fafb",
                    cursor: "pointer",
                    marginBottom: 8,
                  }}
                >
                  {isExpanded ? "Hide comments" : `Show comments (${comments.length})`}
                </button>

                {/* Comments section */}
                {isExpanded && (
                  <div style={{ marginTop: 4, borderTop: "1px solid #eee", paddingTop: 8 }}>
                    <div style={{ marginBottom: 8 }}>
                      <input
                        type="text"
                        placeholder="Add a comment..."
                        value={commentValue}
                        onChange={(e) =>
                          setCommentInputs((prev) => ({ ...prev, [p.id]: e.target.value }))
                        }
                        style={{
                          width: "100%",
                          padding: 8,
                          borderRadius: 4,
                          border: "1px solid #ddd",
                          marginBottom: 4,
                        }}
                      />
                      <button
                        type="button"
                        onClick={() => void submitComment(p.id)}
                        disabled={!commentValue.trim()}
                        style={{
                          fontSize: 12,
                          padding: "4px 10px",
                          borderRadius: 4,
                          border: "none",
                          background: "#2563eb",
                          color: "white",
                          cursor: commentValue.trim() ? "pointer" : "not-allowed",
                        }}
                      >
                        Comment
                      </button>
                    </div>

                    {comments.length === 0 ? (
                      <p style={{ fontSize: 12, color: "#888" }}>No comments yet.</p>
                    ) : (
                      <ul style={{ listStyle: "none", padding: 0, margin: 0, display: "flex", flexDirection: "column", gap: 4 }}>
                        {comments.map((c) => {
                          const isCommentOwner = currentUserId === c.user_id;
                          return (
                          <li
                            key={c.id}
                            style={{
                              fontSize: 12,
                              padding: 8,
                              borderRadius: 4,
                              background: "#f9fafb",
                              border: "1px solid #eee",
                            }}
                          >
                            <div style={{ color: "#555" }}>
                              <strong>
                                {c.author_first_name
                                  ? `${c.author_first_name} ${(c.author_last_name ?? "")}`.trim()
                                  : `User ${c.user_id}`}
                              </strong>{" "}
                              • {new Date(c.created_at).toLocaleString()}
                            </div>
                            <div style={{ display: "flex", justifyContent: "space-between", gap: 8 }}>
                              <span>{c.content}</span>
                              {isCommentOwner && (
                                <button
                                  type="button"
                                  onClick={async () => {
                                    try {
                                      const res = await fetch(
                                        `${BACKEND}/api/posts/${p.id}/comments/${c.id}`,
                                        {
                                          method: "DELETE",
                                          credentials: "include",
                                        }
                                      );
                                      if (!res.ok && res.status !== 204) {
                                        throw new Error(`Delete error: ${res.status}`);
                                      }
                                      setCommentsByPost((prev) => ({
                                        ...prev,
                                        [p.id]: (prev[p.id] || []).filter((cm) => cm.id !== c.id),
                                      }));
                                    } catch (e: unknown) {
                                      const msg =
                                        e instanceof Error ? e.message : "Failed to delete comment";
                                      setError(msg);
                                    }
                                  }}
                                  style={{
                                    fontSize: 11,
                                    padding: "2px 6px",
                                    borderRadius: 4,
                                    border: "1px solid #fbbf24",
                                    background: "#fffbeb",
                                    color: "#92400e",
                                    cursor: "pointer",
                                  }}
                                >
                                  Delete
                                </button>
                              )}
                            </div>
                          </li>
                        );})}
                      </ul>
                    )}
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}
          </div>
        </div>
      )}
    </ProtectedRoute>
  );
}
