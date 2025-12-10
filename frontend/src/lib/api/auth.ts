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

    if (!response.ok) {
      try {
        const errorData = await response.json();
        // if (errorData.message) {
        //   throw new Error(errorData.message);
        // }
      } catch {
        // If JSON parsing fails, continue to status-based error
      }
      handleApiError(response, 'Login failed due to network or server error.');
    }

    const data = await response.json();
    return data;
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


export interface ValidationError {
  field: string;
  message: string;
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
    // Handle new validation error format
    if (data.errors && Array.isArray(data.errors)) {
      // Combine all validation errors into a single message
      const errorMessages = data.errors.map((err: ValidationError) => err.message).join('. ');
      throw new Error(errorMessages);
    }
    // Fallback to old format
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

/**
 * Enhanced error handling for API responses
 */
function handleApiError(response: Response, defaultMessage: string): never {
  let errorMessage = defaultMessage;
  
  try {
    // Try to parse error response
    if (response.headers.get('content-type')?.includes('application/json')) {
      // Response might be JSON, but we need to handle it carefully
      // We'll handle JSON parsing in the calling function
    }
  } catch {
    // If parsing fails, use status-based messages
  }

  // Provide user-friendly error messages based on status codes
  switch (response.status) {
    case 400:
      errorMessage = 'Invalid request. Please check your input.';
      break;
    case 401:
      errorMessage = 'Not authenticated. Please log in.';
      break;
    case 403:
      errorMessage = 'Access denied. You don\'t have permission.';
      break;
    case 404:
      errorMessage = 'Resource not found.';
      break;
    case 409:
      errorMessage = 'Conflict. This resource already exists.';
      break;
    case 500:
      errorMessage = 'Server error. Please try again later.';
      break;
    case 503:
      errorMessage = 'Service unavailable. Please try again later.';
      break;
    default:
      errorMessage = `Request failed with status ${response.status}`;
  }

  throw new Error(errorMessage);
}

export async function getSessionUser(): Promise<SessionUser> {
  const url = 'http://localhost:8082/api/session';

  const response = await fetch(url, {
    method: 'GET',
    credentials: 'include',
  });

  if (!response.ok) {
    // Try to get error message from response
    try {
      const errorData = await response.json();
      if (errorData.message) {
        throw new Error(errorData.message);
      }
    } catch {
      // If JSON parsing fails, use status-based error
    }
    handleApiError(response, 'Not authenticated');
  }

  const data = await response.json();
  // Handle both response formats: { user: {...} } or direct user object
  return data.user || data;
}

// Check if nickname is available
export async function checkNickname(nickname: string): Promise<boolean> {
  const url = `http://localhost:8082/api/users/check-nickname?nickname=${encodeURIComponent(nickname)}`;

  const response = await fetch(url, {
    method: 'GET',
    credentials: 'include', // important for cookies
  });

  if (!response.ok) {
    try {
      const errorData = await response.json();
      if (errorData.message) {
        throw new Error(errorData.message);
      }
    } catch {
      // If JSON parsing fails, continue to status-based error
    }
    handleApiError(response, 'Failed to check nickname');
  }

  const data = await response.json();
  return data.available; // true or false
}
