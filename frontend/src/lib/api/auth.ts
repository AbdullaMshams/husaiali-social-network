interface ApiResponse {
  message : string;
}

interface Credentials {
  email:string;
  password: string;
}
export interface RegistrationData extends Credentials {
    firstName: string;
    lastName: string;
    dateOfBirth: string;
    nickname?: string; // Optional
    aboutMe?: string; // Optional
    avatar?: string; //optional too
}


export async function loginUser(credentials: Credentials): Promise<ApiResponse> {
    const url = 'http://localhost:8082/api/login';

    const response = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type' : 'application/json',
      },
      credentials: 'include',
      body: JSON.stringify(credentials),
    });

    const data = await response.json();

    if(!response.ok){
      throw new Error(data.message || "Login failed due to network or server error.")
    }

    return data
}

export async function logoutUser(): Promise<ApiResponse> {
  const url = 'http://localhost:8082/api/logout';

  const response = await fetch(url, {
    method: 'POST', // 1. Matches your Go handler method check
    credentials: 'include',
    // No headers or body needed; the browser automatically sends the cookie
  });

  const data = await response.json();

  if (!response.ok) {
    throw new Error(data.message || 'Logout failed on the server.');
  }

  // CRITICAL NOTE: The backend's ClearCookie function runs, which instructs the 
  // browser to DELETE the cookie, completing the logout process.

  return data;
}


export async function registerUser(userData: RegistrationData): Promise<ApiResponse> {
  const url = 'http://localhost:8082/api/register';

  const response = await fetch(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    credentials: 'include',
    body: JSON.stringify(userData), // Sends all required registration data
  });

  const data = await response.json();

  if (!response.ok) {
    throw new Error(data.message || 'Registration failed due to server error.');
  }

  return data;
}

export interface SessionUser {
  id: number;
  email: string;
  first_name: string;
  last_name: string;
  nickname?: string;
  avatar?: string;
  about_me?: string;
  date_of_birth?: string;
}

export async function getSessionUser(): Promise<SessionUser> {
  const url = 'http://localhost:8082/api/session';

  const response = await fetch(url, {
    method: 'GET',
    credentials: 'include',
  });

  if (!response.ok) {
    throw new Error('Not authenticated');
  }

  const data = await response.json();
  return data.user;
}

// Check if nickname is available
export async function checkNickname(nickname: string): Promise<boolean> {
  const url = `http://localhost:8082/api/users/check-nickname?nickname=${encodeURIComponent(nickname)}`;

  const response = await fetch(url, {
    method: 'GET',
    credentials: 'include', // important for cookies
  });

  if (!response.ok) {
    throw new Error('Failed to check nickname');
  }

  const data = await response.json();
  return data.available; // true or false
}
