"use client";

import { useEffect, useState } from "react";
import { useParams } from "next/navigation";

type ProfileResponse = {
  profile: {
    id: number;
    firstName: string;
    lastName: string;
    nickname?: string | null;
    aboutMe?: string | null;
    avatarPath?: string | null;
    isPublic: boolean;
    followersCount: number;
    followingCount: number;
    postsCount: number;
  };
  context: {
    isOwner: boolean;
    followStatus: "none" | "pending" | "accepted" | "declined";
    canView: boolean;
  };
};

const API_BASE = "http://localhost:8082";

export default function ProfilePage() {
  const params = useParams();
  const id = params.id;

  const [data, setData] = useState<ProfileResponse | null>(null);
  const [loading, setLoading] = useState(true);

  async function followUser() {
  const res = await fetch(`${API_BASE}/api/follows/${profile.id}`, {
    method: "POST",
    credentials: "include",
  });
  if (res.ok) {
    const result = await res.json();
    setData((prev) =>
      prev ? { ...prev, context: { ...prev.context, followStatus: result.status } } : prev
    );
  }
}

async function unfollowUser() {
  const res = await fetch(`${API_BASE}/api/follows/${profile.id}`, {
    method: "DELETE",
    credentials: "include",
  });
  if (res.ok) {
    setData((prev) =>
      prev ? { ...prev, context: { ...prev.context, followStatus: "none" } } : prev
    );
  }
}


  useEffect(() => {
    async function fetchData() {
      const res = await fetch(`${API_BASE}/api/users/profile/${id}`, {
        credentials: "include",
      });
      const profileData = await res.json();
      setData(profileData);
      setLoading(false);
    }
    if (id) fetchData();
  }, [id]);

  if (loading) return <div>Loading...</div>;
  if (!data) return <div>No profile found</div>;

  const { profile, context } = data;

  return (
    <div className="max-w-2xl mx-auto p-4">
      {/* Profile Header */}
      <div className="flex items-center gap-4 mb-6">
        <div className="w-24 h-24 bg-gray-200 rounded-full" />
        <div>
          <h2 className="text-xl font-bold">
            {profile.nickname ?? `${profile.firstName} ${profile.lastName}`}
          </h2>
          {profile.aboutMe && (
            <p className="text-sm text-gray-600">{profile.aboutMe}</p>
          )}
          <div className="flex gap-4 mt-2">
            <span>{profile.followersCount} Followers</span>
            <span>{profile.followingCount} Following</span>
          </div>
        </div>
      </div>

      {/* Buttons section */}
     <div className="mb-4">
  {context.isOwner ? (
    <button className="px-4 py-2 bg-blue-500 text-white rounded">
      Toggle Private
    </button>
  ) : (
    <div>
      {context.followStatus === "none" && (
        <button
          onClick={followUser}
          className="px-4 py-2 bg-blue-500 text-white rounded"
        >
          Follow
        </button>
      )}
      {context.followStatus === "pending" && (
        <button
          disabled
          className="px-4 py-2 bg-yellow-500 text-white rounded"
        >
          Request Sent
        </button>
      )}
      {context.followStatus === "accepted" && (
        <button
          onClick={unfollowUser}
          className="px-4 py-2 bg-gray-500 text-white rounded"
        >
          Unfollow
        </button>
      )}
    </div>
  )}
</div>


      {/* Posts */}
      {context.canView ? (
        <div>Posts will be shown here…</div>
      ) : (
        <div className="text-gray-500">This profile is private.</div>
      )}
    </div>
  );
}
