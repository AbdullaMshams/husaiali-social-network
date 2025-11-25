

const API_BASE = "http://localhost:8082";

async function checkResponse(res: Response) {
  if (!res.ok) {
    let message = "Request failed";

    try{
      const data = await res.json();
      if (data.error) {
        message = data.error;
      }
    }catch{

    }

    throw new Error(message);
  }

  return res.json();
}

export async function getUserPost(userId:number) {
  const res = await fetch(`${API_BASE}/api/users/${userId}/posts`,{
    method: "GET",
    credentials: "include",
  });

  return checkResponse(res);
}

export async function getFollowers(userId:number) {
  const res = await fetch(`${API_BASE}/api/users/${userId}/followers`,{
    method: "GET",
    credentials: "include",
  });

  return checkResponse(res);
}

export async function getFollowing(userId:number) {
  const res = await fetch(`${API_BASE}/api/users/${userId}/following`,{
    method: "GET",
    credentials: "include",
  });

  return checkResponse(res);
}

export async function sendFollowRequest(targetId:number) {
  const res = await fetch(`${API_BASE}/api/follows/${targetId}`,{
    method: "POST",
    credentials: "include",
  });

  return checkResponse(res);
}

export async function respondToFollowRequest(followerId:number, accept:boolean) {
  const res = await fetch(`${API_BASE}/api/follows/${followerId}/respond`, {
    method: "POST",
    credentials: "include",
    headers: {"Content-Type": "application/json"},
    body: JSON.stringify({accept}),
  });

  return checkResponse(res);
}

export async function unfollow(targetId:number) {
  const res = await fetch(`${API_BASE}/api/follows/${targetId}`,{
    method: "DELETE",
    credentials: "include",
  });

  return checkResponse(res);
}