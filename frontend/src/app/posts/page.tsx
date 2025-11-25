"use client";

import React, { useEffect, useState } from "react";
import { useAuth } from "@/context/AuthContext";

type Post = {
  id: number;
  user_id: number;
  content?: string;
  image_path?: string;
  visibility: "public" | "followers";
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

const BACKEND = process.env.NEXT_PUBLIC_BACKEND_URL || "http://localhost:8082";

export default function PostsPage() {
  const [content, setContent] = useState("");
  const [visibility, setVisibility] = useState<"public" | "followers">("public");
  const [image, setImage] = useState<File | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [posts, setPosts] = useState<Post[]>([]);
  const [commentsByPost, setCommentsByPost] = useState<Record<number, Comment[]>>({});
  const [commentInputs, setCommentInputs] = useState<Record<number, string>>({});
  const [expandedPosts, setExpandedPosts] = useState<Record<number, boolean>>({});
  const { user, isLoading } = useAuth();
  const currentUserId = user?.id;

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
    // Only load when auth state is resolved
    if (!isLoading) {
      loadFeed();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isLoading]);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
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

  if (isLoading) {
    return (
      <div style={{ maxWidth: 800, margin: "20px auto", padding: 16 }}>
        <p>Loading...</p>
      </div>
    );
  }

  if (!user) {
    return (
      <div style={{ maxWidth: 800, margin: "20px auto", padding: 16 }}>
        <h1>Posts</h1>
        <p>You need to be logged in to view and create posts.</p>
        <a href="/login" style={{ color: "#2563eb" }}>Go to Login</a>
      </div>
    );
  }

  return (
    <div style={{ maxWidth: 800, margin: "20px auto", padding: 16 }}>
      <h1>Posts</h1>
      <p style={{ color: "#666" }}>
        Backend: <code>{BACKEND}</code>
      </p>
      <div style={{ marginBottom: 16, display: "flex", gap: 8, alignItems: "center" }}>
        <span style={{ fontSize: 14, color: "#555" }}>Logged in as: {user.email}</span>
        <button onClick={loadFeed}>Reload feed</button>
      </div>

      <form onSubmit={onSubmit} style={{ border: "1px solid #ddd", padding: 12, borderRadius: 8, marginBottom: 24 }}>
        <h3>Create a post</h3>
        <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
          <textarea
            value={content}
            onChange={(e) => setContent(e.target.value)}
            placeholder="What's on your mind?"
            rows={3}
          />
          <div>
            <label>
              Visibility:&nbsp;
              <select
                value={visibility}
                onChange={(e) => setVisibility(e.target.value as "public" | "followers")}
              >
                <option value="public">Public</option>
                <option value="followers">Followers</option>
              </select>
            </label>
          </div>
          <div>
            <input type="file" accept="image/png,image/jpeg,image/gif" onChange={(e) => setImage(e.target.files?.[0] || null)} />
            {image ? <span style={{ marginLeft: 8 }}>{image.name}</span> : null}
          </div>
          <button type="submit" disabled={loading}>{loading ? "Posting..." : "Post"}</button>
          {error ? <div style={{ color: "crimson" }}>{error}</div> : null}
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
                  Post #{p.id} • {user.firstName} • {new Date(p.created_at).toLocaleString()} • {p.visibility}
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
  );
}
