"use client"
import { createContext, useContext, useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { logoutUser } from "@/lib/api/auth";
// import { useAuth } from "@/context/AuthContext";

interface User {
  id: number;
  email: string;
  firstName: string;
}

interface AuthContextType {
  user: User | null;
  isLoading: boolean;
  logout: () => Promise<void>;
  checkSession: () => Promise<void>; 
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

async function fetchCurrentUser(): Promise<User | null> {
    // 🔑 The browser AUTOMATICALLY sends the session cookie with this request.
    const response = await fetch('http://localhost:8082/api/session' , {
      credentials: 'include',
    });

    if (response.status === 200) {
        // Success: The backend sent the user data.
        const data = await response.json();
        // Handle both response formats: { user: {...} } or direct user object
        const userData = data.user || data;
        // Map to our User interface format
        return {
          id: userData.id || userData.user_id,
          email: userData.email,
          firstName: userData.first_name || userData.firstName,
        };
    }
    // Failure (401 Unauthorized, 500, etc.): User is not logged in.
    return null;
}

// --- 3. THE PROVIDER COMPONENT ---
export function AuthProvider({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const [user, setUser] = useState<User | null>(null);
  const [isLoading, setIsLoading] = useState(true); // Start as loading

  // Handles global logout action
  const handleLogout = async () => {
    await logoutUser(); // API call to clear cookie on backend/browser
    setUser(null);      // Clear local state
    // Force a full page reload to ensure session is properly cleared
    window.location.href = '/';
  };

  // The core function that runs on app startup
  const checkSession = async () => {
    const currentUser = await fetchCurrentUser();
    setUser(currentUser); // Sets the user object or null
    setIsLoading(false); // Stops the loading state
  };

  // 🔑 useEffect: Runs checkSession ONLY once when the component mounts
  useEffect(() => {
    checkSession();
  }, []); // Empty dependency array ensures it runs once

  return (
  <AuthContext.Provider value={{ 
    user, 
    isLoading, 
    logout: handleLogout, 
    // 🔑 EXPOSE checkSession HERE:
    checkSession, 
  }}> 
    {children}
  </AuthContext.Provider>
);
}

// --- 4. THE CUSTOM HOOK ---
export const useAuth = () => {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};