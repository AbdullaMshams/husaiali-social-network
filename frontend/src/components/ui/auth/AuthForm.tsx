"use client";
import { useState, useCallback } from "react"
import { useRouter } from "next/navigation" 
// (Ensure all these component imports match your file paths, e.g., @/components/ui/card)
import { 
  Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle, 
} from "@/components/ui/card" 
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Button } from "@/components/ui/button" 

// Import your API service
import { loginUser, registerUser, RegistrationData } from "@/lib/api/auth" 

import { useAuth } from "@/context/AuthContext";

type AuthType = 'login' | 'register';

interface AuthFormProps {
  type: AuthType;
}

export default function AuthForm({ type }: AuthFormProps) {
  const isLogin = type === 'login';
  const router = useRouter();
  
  // --- STATE (from our last step) ---
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [dateOfBirth, setDateOfBirth] = useState('');
  const [avatar, setAvatar] = useState(''); 
  //session checker
  const {checkSession} = useAuth()
  
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // --- HANDLER (from our last step, copied here for clarity) ---
  const handleSubmit = useCallback(async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setIsLoading(true);

    try {
      if (isLogin) {
        await loginUser({ email, password });
        await checkSession();
        router.push('/'); 
      } else {
        const userData: RegistrationData = {
          email,
          password,
          firstName,
          lastName,
          dateOfBirth,
          avatar: avatar || undefined, 
          // Omit nickname and aboutMe if not included in form
        };
        
        await registerUser(userData);
        router.push('/login?success=true'); 
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'An unknown error occurred.');
    } finally {
      setIsLoading(false);
    }
  }, [email, password, firstName, lastName, dateOfBirth, avatar, isLogin, router, checkSession]); 


  return (
    <Card className="w-full max-w-lg">
      <CardHeader>
        <CardTitle>{isLogin ? "Welcome Back" : "Create Your Account"}</CardTitle>
        <CardDescription>
          {isLogin 
            ? "Enter your email and password to log in."
            : "Please fill in all required details to sign up."
          }
        </CardDescription>
      </CardHeader>
      
      {/* 🔑 Connect the form tag to the handler */}
      <CardContent>
        <form onSubmit={handleSubmit}> 
          <div className="flex flex-col gap-6">
            
            {/* EMAIL INPUT */}
            <div className="grid gap-2">
              <Label htmlFor="email">Email</Label>
              <Input
                id="email"
                type="email"
                placeholder="m@example.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
              />
            </div>
            
            {/* PASSWORD INPUT */}
            <div className="grid gap-2">
              <Label htmlFor="password">Password</Label>
              <Input 
                id="password" 
                type="password" 
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required 
              />
            </div>
            
            {/* --- CONDITIONAL REGISTRATION FIELDS --- */}
            {!isLogin && (
              <>
                <div className="grid grid-cols-2 gap-4">
                  <div className="grid gap-2">
                    <Label htmlFor="firstName">First Name</Label>
                    <Input id="firstName" value={firstName} onChange={(e) => setFirstName(e.target.value)} required />
                  </div>
                  <div className="grid gap-2">
                    <Label htmlFor="lastName">Last Name</Label>
                    <Input id="lastName" value={lastName} onChange={(e) => setLastName(e.target.value)} required />
                  </div>
                </div>
                <div className="grid gap-2">
                  <Label htmlFor="dateOfBirth">Date of Birth</Label>
                  <Input id="dateOfBirth" type="date" value={dateOfBirth} onChange={(e) => setDateOfBirth(e.target.value)} required />
                </div>
                 <div className="grid gap-2">
                  <Label htmlFor="avatar">Avatar URL (Optional)</Label>
                  <Input 
                    id="avatar" 
                    placeholder="https://example.com/pic.jpg"
                    value={avatar} 
                    onChange={(e) => setAvatar(e.target.value)} 
                  />
                </div>
              </>
            )}
            
            {/* ERROR MESSAGE DISPLAY */}
            {error && (
                <p className="text-sm text-red-600 font-medium">{error}</p>
            )}

            {/* Submitting the form will trigger the handleSubmit function */}
            <Button 
                type="submit" 
                className="w-full mt-4"
                disabled={isLoading}
            >
                {isLoading ? "Processing..." : (isLogin ? "Login" : "Sign Up")}
            </Button>

          </div>
        </form>
      </CardContent>
      <CardFooter className="flex-col gap-2">
        {/* You can remove the social login button if you don't need it yet */}
        {isLogin && <Button variant="neutral" className="w-full">Login with Google</Button>}

        <div className="mt-4 text-center text-sm">
          {isLogin ? "Don't have an account?" : "Already have an account?"}{" "}
          <a 
            href={isLogin ? "/register" : "/login"} 
            className="underline underline-offset-4"
          >
            {isLogin ? "Sign up" : "Log in"}
          </a>
        </div>
      </CardFooter>
    </Card>
  );
}