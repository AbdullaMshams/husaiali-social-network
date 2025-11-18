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
};

const BACKEND = process.env.NEXT_PUBLIC_BACKEND_URL || "http://localhost:8082";

export default function PostsPage() {
  const [content, setContent] = useState("");
  const [visibility, setVisibility] = useState<"public" | "followers">("public");
  const [image, setImage] = useState<File | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [posts, setPosts] = useState<Post[]>([]);
  const { user, isLoading } = useAuth();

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
          {posts.map((p) => (
            <li key={p.id} style={{ border: "1px solid #eee", borderRadius: 8, padding: 12 }}>
              <div style={{ fontSize: 12, color: "#666" }}>
                Post #{p.id} • user {p.user_id} • {new Date(p.created_at).toLocaleString()} • {p.visibility}
              </div>
              {p.content ? <p style={{ whiteSpace: "pre-wrap" }}>{p.content}</p> : null}
              {p.image_path ? (
                <div>
                  <img
                    src={`${BACKEND}${p.image_path}`}
                    alt="post image"
                    style={{ maxWidth: "100%", borderRadius: 8, border: "1px solid #ddd" }}
                  />
                </div>
              ) : null}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
