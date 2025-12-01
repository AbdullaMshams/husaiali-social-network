const API_BASE = "http://localhost:8082";

export async function getSessionUser() {
  const res = await fetch(`${API_BASE}/api/session`, {
    method: "GET",
    credentials: "include",
  });
  if (!res.ok) throw new Error(`Session failed: ${res.status}`);
  return res.json() as Promise<{ id: number }>;
}

export async function getProfileById(userId: number) {
  const res = await fetch(`${API_BASE}/api/users/profile/${userId}`, {
    method: "GET",
    credentials: "include",
  });
  if (!res.ok) throw new Error(`Profile failed: ${res.status}`);
  return res.json(); // returns { profile, context }
}