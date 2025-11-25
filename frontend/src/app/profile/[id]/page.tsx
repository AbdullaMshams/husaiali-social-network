"use client";

import { useEffect, useState } from "react";
import { useParams } from "next/navigation";

export default function ProfilePage() {

  const params = useParams();
  const id = params.id;

  const [visitedUser, setVisitedUser] = useState(null);
  const [loggedInUser, setLoggedInUser] = useState(null);
  const [isOwner, setIsOwner] = useState(false);

  useEffect(() => {
    async function fetchData() {
      const res1 = await fetch(`http://localhost:8082/api/user/${id}`);
      const res2 = await fetch(`http://localhost:8082/auth/profile`, {
        credentials: "include",
      });

      const visited = await res1.json();
      const logged = await res2.json();

      setVisitedUser(visited);
      setLoggedInUser(logged);

      if (logged.id === visited.id) setIsOwner(true);
    }

    if (id) fetchData();
  }, [id]);

  if (!visitedUser) return <div>Loading...</div>;

return (
  <div className="max-w-2xl mx-auto p-4">
    {/* Profile Header */}
    <div className="flex items-center gap-4 mb-6">
      {/* Profile image */}
      <div className="w-24 h-24 bg-gray-200 rounded-full" />

      {/* Profile main info */}
      <div>
        <h2 className="text-xl font-bold">{visitedUser.username}</h2>
        <p className="text-sm text-gray-600">{visitedUser.bio}</p>

        {/* Followers / Following */}
        <div className="flex gap-4 mt-2">
          <span>{visitedUser.followersCount} Followers</span>
          <span>{visitedUser.followingCount} Following</span>
        </div>
      </div>
    </div>

    {/* Buttons section */}
    <div className="mb-4">
      {/* Here we will add: Follow / Unfollow buttons or Private toggle */}
      {isOwner ? (
        <div>
          <button className="px-4 py-2 bg-blue-500 text-white rounded">
            Toggle Private
          </button>
        </div>
      ):(
        <div>
              {/* follow/unfollow/request button will go here */}
        </div>
      )}
    </div>

    {/* More content will come later */}
  </div>
);
}
