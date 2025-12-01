"use client";

import { useEffect, useState } from "react";
import AppSidebar from "@/components/AppSidebar";
import { SidebarProvider, SidebarInset } from "@/components/ui/sidebar";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { LogOut } from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { respondToFollowRequest } from "@/lib/api/follows";

type ProfileResponse = {
  profile: {
    id: number;
    email: string;
    firstName: string;
    lastName: string;
    nickname?: string | null;
    aboutMe?: string | null;
    avatarPath?: string | null;
    isPublic: boolean;
    followersCount: number;
    followingCount: number;
    pendingCount: number;
    postsCount: number;
    created_at?: string;
    createdAt?: string;
  };
  context: {
    isOwner: boolean;
    followStatus: "none" | "pending" | "accepted" | "declined";
    canView: boolean;
  };
};

type Post = {
  id: number;
  content: string;
  created_at: string;
};

type PendingRequest = {
  id: number;
  firstName: string;
  lastName: string;
  nickname?: string | null;
  avatarPath?: string | null;
};

const API_BASE = "http://localhost:8082";

export default function ProfilePage() {
  const [data, setData] = useState<ProfileResponse | null>(null);
  const [posts, setPosts] = useState<Post[]>([]);
  const [pendingRequests, setPendingRequests] = useState<PendingRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const { logout } = useAuth();

  async function togglePrivacy() {
    if (!data) return;
    const res = await fetch(`${API_BASE}/api/users/privacy`, {
      method: "PATCH",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ isPublic: !data.profile.isPublic }),
    });
    if (res.ok) {
      const updated = await res.json();
      setData((prev) =>
        prev ? { ...prev, profile: { ...prev.profile, isPublic: updated.isPublic } } : prev
      );
    }
  }

  async function handleRespondToRequest(followerId: number, accept: boolean) {
    try {
      await respondToFollowRequest(followerId, accept);
      // Remove the request from the list
      setPendingRequests((prev) => prev.filter((req) => req.id !== followerId));
      // Update pending count
      if (data) {
        setData((prev) =>
          prev
            ? {
                ...prev,
                profile: {
                  ...prev.profile,
                  pendingCount: Math.max(0, prev.profile.pendingCount - 1),
                },
              }
            : null
        );
      }
    } catch (err) {
      console.error("Failed to respond to request:", err);
    }
  }

  useEffect(() => {
    async function loadProfile() {
      try {
        const sessionRes = await fetch(`${API_BASE}/api/session`, {
          credentials: "include",
        });
        if (!sessionRes.ok) {
          setError("Not logged in");
          setLoading(false);
          return;
        }
        const session = await sessionRes.json();

        // Support multiple possible shapes returned by the backend session endpoint:
        // - { id: 1, ... }
        // - { user: { id: 1, ... } }
        const userId: number | null =
          (session && (session.id ?? session.user?.id ?? session.user?.user_id ?? session.userId)) || null;

        if (!userId) {
          setError("Failed to determine session user id");
          setLoading(false);
          return;
        }

        const profileRes = await fetch(`${API_BASE}/api/users/profile/${userId}`, {
          credentials: "include",
        });
        if (!profileRes.ok) throw new Error("Profile fetch failed");
        const profileData = await profileRes.json();
        setData(profileData);

        const postsRes = await fetch(`${API_BASE}/api/users/${userId}/posts`, {
          credentials: "include",
        });
        if (postsRes.ok) setPosts(await postsRes.json());

        // Fetch pending requests
        const pendingRes = await fetch(`${API_BASE}/api/users/${userId}/pending`, {
          credentials: "include",
        });
        if (pendingRes.ok) {
          const pending = await pendingRes.json();
          setPendingRequests(pending);
        }

        setLoading(false);
      } catch (err: any) {
        setError(err.message);
        setLoading(false);
      }
    }
    loadProfile();
  }, []);

  if (loading) return (
    <SidebarProvider>
      <AppSidebar />
      <SidebarInset>
        <div className="flex items-center justify-center min-h-screen">
          <p>Loading profile…</p>
        </div>
      </SidebarInset>
    </SidebarProvider>
  );
  
  if (error) return (
    <SidebarProvider>
      <AppSidebar />
      <SidebarInset>
        <div className="flex items-center justify-center min-h-screen">
          <p className="text-red-500">{error}</p>
        </div>
      </SidebarInset>
    </SidebarProvider>
  );
  
  if (!data) return null;

  const { profile } = data;
  const createdDate = profile.createdAt || profile.created_at;
  const createdYear = createdDate ? new Date(createdDate).getFullYear() : new Date().getFullYear();
  const profileImageUrl = profile.avatarPath 
    ? `${API_BASE}${profile.avatarPath}` 
    : null;

  return (
    <SidebarProvider>
      <AppSidebar />
      <SidebarInset>
        <div className="min-h-screen bg-background p-6">
          <div className="mx-auto max-w-6xl">
            <div className="grid gap-6 md:grid-cols-[2fr_1fr]">
              {/* Primary profile panel */}
              <Card className="border-2 border-border">
                <CardContent className="flex flex-col gap-6 p-6 md:flex-row">
                  <div className="mx-auto w-full max-w-[260px] overflow-hidden rounded-base border-2 border-border md:w-2/5">
                    {profileImageUrl ? (
                      <img
                        src={profileImageUrl}
                        alt="Profile"
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <div className="flex h-full items-center justify-center text-lg font-heading">
                        Profile Page
                      </div>
                    )}
                  </div>

                  <div className="flex w-full flex-col gap-4 md:w-3/5">
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <h1 className="text-2xl font-heading">
                          {profile.firstName} {profile.lastName}
                        </h1>
                        <p className="text-sm text-foreground/70">
                          @{profile.nickname ?? "username"}
                        </p>
                      </div>
                      <Button size="sm" variant="neutral">
                        Edit
                      </Button>
                    </div>

                    <div className="grid grid-cols-3 gap-3">
                      {[
                        { label: "Followers", value: profile.followersCount },
                        { label: "Following", value: profile.followingCount },
                        { label: "Since", value: createdYear },
                      ].map((stat) => (
                        <div
                          key={stat.label}
                          className="rounded-base border border-border bg-secondary-background px-4 py-3 text-center"
                        >
                          <p className="text-xl font-heading">{stat.value}</p>
                          <p className="text-xs text-foreground/70">{stat.label}</p>
                        </div>
                      ))}
                    </div>

                    <p className="text-sm text-foreground/80">
                      {profile.aboutMe ??
                        "It is a long established fact that a reader will be distracted by the readable content of a page when looking at its layout."}
                    </p>

                    <div className="flex justify-end">
                      <Button onClick={logout} size="sm" variant="neutral" className="px-5">
                        <LogOut className="mr-2 h-4 w-4" />
                        Logout
                      </Button>
                    </div>
                  </div>
                </CardContent>
              </Card>

              <div className="flex flex-col gap-6">
                {/* Privacy toggle */}
                <Card className="border-2 border-border">
                  <CardContent className="flex flex-col gap-4 p-4">
                    <div className="flex gap-3">
                      <Button
                        onClick={togglePrivacy}
                        className={`flex-1 ${
                          profile.isPublic ? "bg-main text-main-foreground" : ""
                        }`}
                        variant={profile.isPublic ? "default" : "neutral"}
                      >
                        Public
                      </Button>
                      <Button
                        onClick={togglePrivacy}
                        className={`flex-1 ${
                          !profile.isPublic ? "bg-main text-main-foreground" : ""
                        }`}
                        variant={!profile.isPublic ? "default" : "neutral"}
                      >
                        Private
                      </Button>
                    </div>
                  </CardContent>
                </Card>

                {/* Pending list */}
                <Card className="flex-1 border-2 border-border">
                  <CardContent className="flex h-full flex-col gap-4 p-4">
                    <div>
                      <p className="text-sm font-heading">Pending</p>
                    </div>
                    <div className="space-y-3">
                      {pendingRequests.length === 0 ? (
                        <p className="text-xs text-foreground/70">
                          No pending follow requests at the moment.
                        </p>
                      ) : (
                        pendingRequests.map((req) => (
                          <div
                            key={req.id}
                            className="rounded-base border border-border bg-secondary-background p-3 text-sm"
                          >
                            <div className="mb-3 flex items-center gap-3">
                              <div className="h-10 w-10 overflow-hidden rounded-full border border-border bg-background flex items-center justify-center">
                                {req.avatarPath ? (
                                  <img
                                    src={`${API_BASE}${req.avatarPath}`}
                                    alt=""
                                    className="h-full w-full object-cover"
                                  />
                                ) : (
                                  <span className="text-xs font-heading">
                                    {req.firstName?.[0]}
                                    {req.lastName?.[0]}
                                  </span>
                                )}
                              </div>
                              <div>
                                <p className="font-heading">
                                  {req.firstName} {req.lastName}
                                </p>
                                <p className="text-[11px] text-foreground/60">
                                  @{req.nickname ?? "user"}
                                </p>
                              </div>
                            </div>
                            <div className="flex gap-2">
                              <Button
                                onClick={() => handleRespondToRequest(req.id, true)}
                                size="sm"
                                className="flex-1 bg-main text-main-foreground"
                              >
                                Accept
                              </Button>
                              <Button
                                onClick={() => handleRespondToRequest(req.id, false)}
                                size="sm"
                                variant="neutral"
                                className="flex-1"
                              >
                                Decline
                              </Button>
                            </div>
                          </div>
                        ))
                      )}
                    </div>
                  </CardContent>
                </Card>
              </div>
            </div>

            {/* My Posts Section */}
            <div className="mt-6">
              <h2 className="text-2xl font-heading mb-4">My Posts</h2>
              <Card>
                <CardContent className="p-6">
                  {posts.length === 0 ? (
                    <p className="text-foreground/60 text-sm">No posts yet.</p>
                  ) : (
                    <ul className="space-y-3">
                      {posts.map((p) => (
                        <li
                          key={p.id}
                          className="text-sm bg-secondary-background border-2 border-border rounded-base p-4"
                        >
                          {p.content}
                        </li>
                      ))}
                    </ul>
                  )}
                </CardContent>
              </Card>
            </div>
          </div>
        </div>
      </SidebarInset>
    </SidebarProvider>
  );
}
