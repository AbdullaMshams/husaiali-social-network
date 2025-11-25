"use client";

import { sendFollowRequest, unfollow } from "@/lib/api/follows";

export default function TestPage() {
  async function test() {
    try {
      const result = await unfollow(2);
      console.log(result);
    } catch (err) {
      console.error(err);
    }
  }

  return (
    <button onClick={test} className="p-4 bg-blue-500 text-white">
      Test Follow Request
    </button>
  );
}
