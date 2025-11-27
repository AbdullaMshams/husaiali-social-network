"use client";

import { useEffect, useState } from "react";
import AppSidebar from "@/components/AppSidebar";
import { SidebarProvider } from "@/components/ui/sidebar";

// Types
type SessionUser = {
  id: number;
  email: string;
  firstName: string;
};

type NullableString = {
  String: string;
  Valid: boolean;
} | null;

type BasicUser = {
  id: number;
  email: string;
  firstName: string;
  lastName: string;
  nickname?: NullableString;
  isPublic: number;
};

type Post = {
  id: number;
  content: string;
  createdAt: string;
};

const API_BASE = "http://localhost:8082";

export default function ProfilePage() {
  const [user, setUser] = useState<SessionUser | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [posts, setPosts] = useState<Post[]>([]);
  const [followers, setFollowers] = useState<BasicUser[]>([]);
  const [following, setFollowing] = useState<BasicUser[]>([]);

  // Load logged-in user session
  useEffect(() => {
    async function loadSession() {
      try {
        const res = await fetch(`${API_BASE}/api/session`, {
          credentials: "include",
        });

        if (!res.ok) {
          setError("Not logged in");
          setLoading(false);
          return;
        }

        const data = await res.json();
        setUser(data);
        setLoading(false);
      } catch (err) {
        setError("Network error");
        setLoading(false);
      }
    }
    loadSession();
  }, []);

  // Load user's own posts + followers + following
  useEffect(() => {
    if (!user) return;

    const userId = user.id;

    async function loadProfileData() {
      try {
        const postsRes = await fetch(
          `${API_BASE}/api/users/${userId}/posts`,
          { credentials: "include" }
        );
        if (postsRes.ok) setPosts(await postsRes.json());

        const folRes = await fetch(
          `${API_BASE}/api/users/${userId}/followers`,
          { credentials: "include" }
        );
        if (folRes.ok) setFollowers(await folRes.json());

        const ingRes = await fetch(
          `${API_BASE}/api/users/${userId}/following`,
          { credentials: "include" }
        );
        if (ingRes.ok) setFollowing(await ingRes.json());
      } catch (err) {
        console.log(err);
      }
    }

    loadProfileData();
  }, [user]);

  return (
    <SidebarProvider>
      <div className="flex min-h-screen">
        <AppSidebar />

        <main className="flex-1 p-6">
          {loading && <p>Loading profile…</p>}
          {error && <p className="text-red-500">{error}</p>}

          {user && (
            <>
              <h1 className="text-2xl font-bold">My Profile</h1>
              <p>Email: {user.email}</p>

              {/* Followers */}
              <h2 className="text-xl mt-6 font-semibold">
                Followers ({followers.length})
              </h2>
              <ul className="ml-4 list-disc">
                {followers.map((f) => (
                  <li key={f.id}>{f.email}</li>
                ))}
              </ul>

              {/* Following */}
              <h2 className="text-xl mt-6 font-semibold">
                Following ({following.length})
              </h2>
              <ul className="ml-4 list-disc">
                {following.map((f) => (
                  <li key={f.id}>{f.email}</li>
                ))}
              </ul>

              {/* Posts */}
              <h2 className="text-xl mt-6 font-semibold">Posts</h2>
              <ul className="ml-4 list-disc">
                {posts.map((p) => (
                  <li key={p.id}>{p.content}</li>
                ))}
              </ul>
            </>
          )}
        </main>
      </div>
    </SidebarProvider>
  );
}
