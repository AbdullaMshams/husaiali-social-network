# Authentication & Profile System - Complete Explanation

## 📋 Table of Contents
1. [Registration Flow](#1-registration-flow)
2. [Login Flow](#2-login-flow)
3. [Session Management](#3-session-management)
4. [Profile Pages](#4-profile-pages)

---

## 1. Registration Flow

### Frontend Process (Step-by-Step)

#### Step 1: User Fills Registration Form
- **Location**: `frontend/src/components/AuthPage/RegisterWizard.tsx`
- User enters data in 3 steps:
  - **Step 1**: First Name, Last Name, Email, Password, Date of Birth
  - **Step 2**: Nickname (optional)
  - **Step 3**: About Me (optional)

#### Step 2: Client-Side Validation
- **Location**: `RegisterWizard.tsx` → `validateStep()` function
- **What happens**:
  - Checks if fields are filled
  - Validates email format (must contain @ and valid domain)
  - Validates password (min 8 chars, uppercase, lowercase, number, no spaces)
  - Validates age (must be 13-120 years old)
  - Validates nickname format (if provided)

#### Step 3: Backend Validation (Before Moving to Next Step)
- **When**: User clicks "Next" button on Step 1
- **What happens**:
  - Frontend calls: `GET /api/users/check-email?email=user@example.com`
  - Backend checks if email already exists in database
  - If email is taken → Shows error, prevents moving forward
  - If email is available → Allows moving to Step 2

- **For Nickname (Step 2)**:
  - Frontend calls: `GET /api/users/check-nickname?nickname=username`
  - Backend checks if nickname is available
  - If taken → Shows error
  - If available → Allows proceeding

#### Step 4: Final Submission
- **When**: User clicks "Create Account" on Step 3
- **What happens**:
  1. If no nickname provided → Frontend generates one automatically:
     - Format: `firstname.lastname` (e.g., "john.doe")
     - If taken, adds number: `john.doe1`, `john.doe2`, etc.
     - Keeps checking until finds available one
  
  2. Frontend sends POST request to backend:
     ```javascript
     POST /api/register
     Body: {
       firstName: "John",
       lastName: "Doe",
       email: "john@example.com",
       password: "SecurePass123",
       dateOfBirth: "2000-01-15",
       nickname: "john.doe",
       aboutMe: "Optional text"
     }
     ```

### Backend Process (Step-by-Step)

#### Step 1: Receive Registration Request
- **Location**: `backend/controllers/auth.go` → `RegisterHandler()`
- **What happens**:
  - Backend receives POST request at `/api/register`
  - Extracts JSON data from request body

#### Step 2: Backend Validation
- **What gets validated**:
  - First Name: Required, max 50 characters
  - Last Name: Required, max 50 characters
  - Email: Required, must match regex pattern `^[\w@]+@[A-Za-z]+(?:\.[A-Za-z]+)+$`
  - Password: Required, min 8 chars, must have uppercase, lowercase, number, no spaces
  - Date of Birth: Required, must be valid date, age must be 13-120
  - Nickname: If provided, must be 2-24 chars, only letters/numbers/./_/-

#### Step 3: Check Email Uniqueness
- **Location**: `backend/models/user.go` → `IsEmailAvailable()`
- **What happens**:
  - Queries database: `SELECT id FROM users WHERE email = ?`
  - If email exists → Returns `false` (not available)
  - If email doesn't exist → Returns `true` (available)
- **If email is taken**: Returns HTTP 409 (Conflict) with error message

#### Step 4: Hash Password
- **Location**: `backend/models/user.go` → `HashPassword()`
- **What happens**:
  - Uses `bcrypt` library to hash the password
  - Password is NEVER stored in plain text
  - Creates a secure hash that cannot be reversed

#### Step 5: Save User to Database
- **Location**: `backend/models/user.go` → `CreateUser()`
- **What happens**:
  - Executes SQL INSERT statement:
    ```sql
    INSERT INTO users(
        email, password_hash, first_name, last_name, date_of_birth, 
        nickname, about_me, avatar, is_public
    ) VALUES(?,?,?,?,?,?,?,?,?)
    ```
  - Stores hashed password (not plain text!)
  - Sets `is_public = 1` (true) by default
  - Returns the new user's ID

#### Step 6: Send Response
- **Backend Response**:
  ```json
  {
    "message": "Registration successful."
  }
  ```
  - HTTP Status: 201 (Created)

### What Happens After Registration

1. **Auto-Login**: Frontend automatically logs the user in
2. **Redirect**: User is redirected to home page (`/`)
3. **Session Created**: A session cookie is set (see Login Flow below)

---

## 2. Login Flow

### Frontend Process

#### Step 1: User Enters Credentials
- **Location**: `frontend/src/components/AuthPage/LoginForm.tsx`
- User enters:
  - Email address
  - Password

#### Step 2: Client-Side Validation
- **What gets validated**:
  - Email must not be empty
  - Email must contain "@" symbol
  - Email must match valid format
  - Password must not be empty

#### Step 3: Send Login Request
- **Location**: `frontend/src/lib/api/auth.ts` → `loginUser()`
- **What happens**:
  ```javascript
  POST /api/login
  Headers: {
    'Content-Type': 'application/json'
  }
  Body: {
    email: "john@example.com",
    password: "SecurePass123"
  }
  ```
  - **Important**: `credentials: 'include'` is set
  - This tells the browser to send/receive cookies automatically

### Backend Process

#### Step 1: Receive Login Request
- **Location**: `backend/controllers/auth.go` → `LoginHandler()`
- **What happens**:
  - Backend receives POST request at `/api/login`
  - Extracts email and password from JSON body

#### Step 2: Find User by Email
- **Location**: `backend/models/user.go` → `GetUserByEmail()`
- **What happens**:
  - Executes SQL query:
    ```sql
    SELECT id, email, password_hash, first_name, last_name, 
           date_of_birth, nickname, about_me, avatar, is_public, created_at
    FROM users 
    WHERE email = ?
    ```
  - If user not found → Returns HTTP 401 (Unauthorized)
  - If user found → Returns user object with hashed password

#### Step 3: Verify Password
- **Location**: `backend/models/user.go` → `CheckPassword()`
- **What happens**:
  - Uses `bcrypt.CompareHashAndPassword()` to compare:
    - Stored hash (from database)
    - User's entered password (plain text)
  - If passwords match → Returns `true`
  - If passwords don't match → Returns `false`
  - **If password is wrong**: Returns HTTP 401 (Unauthorized)

#### Step 4: Create Session
- **Location**: `backend/models/user.go` → `CreateSession()`
- **What happens**:
  1. Generates a unique session UUID (random string)
  2. Sets expiry time (e.g., 7 days from now)
  3. Saves to database:
     ```sql
     INSERT INTO sessions (uuid, user_id, expiry)
     VALUES (?, ?, ?)
     ```
  4. Returns session object with UUID and expiry

#### Step 5: Set Session Cookie
- **Location**: `backend/pkg/db/session/session.go` → `SetCookie()`
- **What happens**:
  - Creates HTTP cookie with:
    - **Name**: `session_token`
    - **Value**: Session UUID (e.g., "abc123-def456-...")
    - **Expires**: Session expiry time
    - **HttpOnly**: `true` (JavaScript cannot access it - security!)
    - **Path**: `/` (cookie available for entire site)
    - **Secure**: `false` (for localhost development)
  - Cookie is sent to browser in HTTP response headers

#### Step 6: Send Success Response
- **Backend Response**:
  ```json
  {
    "message": "Login successful"
  }
  ```
  - HTTP Status: 200 (OK)
  - **Cookie is automatically included in response headers**

### What Happens After Login

1. **Frontend receives response**:
   - Cookie is automatically stored by browser
   - Frontend calls `checkSession()` to verify login

2. **Session Verification**:
   - Frontend calls: `GET /api/session`
   - Browser automatically sends `session_token` cookie
   - Backend validates cookie and returns user data
   - Frontend stores user in `AuthContext`

3. **Redirect**: User is redirected to home page (`/`)

---

## 3. Session Management

### How Sessions Work

#### What is a Session?
- A session is a way to remember that a user is logged in
- Instead of asking for password every time, we use a **session cookie**
- The cookie contains a unique ID (UUID) that links to the user in the database

#### Session Cookie Details
- **Cookie Name**: `session_token`
- **Contains**: A unique UUID (e.g., "550e8400-e29b-41d4-a716-446655440000")
- **Stored**: In browser's cookie storage
- **Sent**: Automatically with every request to the backend
- **Security**: HttpOnly (JavaScript cannot read it - prevents XSS attacks)

### Session Verification Flow

#### When Frontend Needs to Check if User is Logged In

1. **On App Startup**:
   - **Location**: `frontend/src/context/AuthContext.tsx`
   - **What happens**:
     ```javascript
     GET /api/session
     Headers: {
       Cookie: session_token=abc123-def456-...
     }
     ```
     - Browser automatically includes the cookie
     - No manual code needed!

2. **Backend Validates Session**:
   - **Location**: `backend/controllers/auth.go` → `GetSessionUser()`
   - **What happens**:
     1. Extracts `session_token` cookie from request
     2. Looks up session in database:
        ```sql
        SELECT uuid, user_id, expiry
        FROM sessions
        WHERE uuid = ?
        ```
     3. Checks if session exists and hasn't expired
     4. If valid → Gets user data from `users` table
     5. Returns user information:
        ```json
        {
          "user": {
            "id": 1,
            "email": "john@example.com",
            "first_name": "John",
            "last_name": "Doe",
            "nickname": "john.doe"
          }
        }
        ```
     6. If invalid/expired → Returns HTTP 401 (Unauthorized)

3. **Frontend Updates State**:
   - If session is valid → Sets `user` in `AuthContext`
   - If session is invalid → Sets `user = null`
   - App knows if user is logged in or not

### Session Usage Throughout App

#### Every Protected Route
- **Location**: `frontend/src/components/ProtectedRoute.tsx`
- **What happens**:
  - Checks if `user` exists in `AuthContext`
  - If no user → Redirects to landing page (`/`)
  - If user exists → Shows the protected page

#### Every API Call
- **What happens**:
  - Frontend makes API call with `credentials: 'include'`
  - Browser automatically sends `session_token` cookie
  - Backend uses `GetAuthenticatedUserID()` to get current user:
    ```go
    func GetAuthenticatedUserID(db *sql.DB, r *http.Request) (int, error) {
        // 1. Get session_token cookie
        sessionID, err := session.GetSessionIDFromRequest(r)
        
        // 2. Look up session in database
        sess, err := models.GetSessionByUUID(db, sessionID)
        
        // 3. Return user_id from session
        return sess.UserID, nil
    }
    ```
  - Backend now knows which user made the request

### Logout Flow

#### Frontend
- **Location**: `frontend/src/lib/api/auth.ts` → `logoutUser()`
- **What happens**:
  ```javascript
  POST /api/logout
  Headers: {
    Cookie: session_token=abc123-def456-...
  }
  ```

#### Backend
- **Location**: `backend/controllers/auth.go` → `LogoutHandler()`
- **What happens**:
  1. Gets `session_token` cookie from request
  2. Deletes session from database:
     ```sql
     DELETE FROM sessions WHERE uuid = ?
     ```
  3. Clears cookie in browser:
     - Sets cookie with empty value
     - Sets expiry to past date (Unix epoch 0)
  4. Returns success response

#### Result
- Session deleted from database
- Cookie removed from browser
- User is logged out

---

## 4. Profile Pages

### Profile Data Structure

#### What is a Profile?
- A profile contains all information about a user:
  - Basic info: First Name, Last Name, Email, Date of Birth
  - Optional info: Nickname, About Me, Avatar
  - Privacy setting: Is Public (true/false)
  - Statistics: Followers Count, Following Count, Posts Count, Pending Requests Count

### Getting Profile Data

#### Frontend Request
- **Location**: `frontend/src/app/profile/page.tsx` (owner's profile)
- **What happens**:
  ```javascript
  GET /api/users/profile/1
  Headers: {
    Cookie: session_token=abc123-def456-...
  }
  ```
  - `/1` is the user ID whose profile we want to see
  - Browser automatically sends session cookie

#### Backend Process

**Step 1: Extract Profile ID**
- **Location**: `backend/controllers/profile.go` → `GetUserProfileHandler()`
- **What happens**:
  - Extracts user ID from URL: `/api/users/profile/1` → `1`
  - Validates that ID is a valid number

**Step 2: Authenticate Current Visitor**
- **What happens**:
  - Tries to get current user from session cookie
  - If cookie exists → Gets `currentUserID`
  - If no cookie → `currentUserID = 0` (guest/not logged in)
  - **Note**: Profile can be viewed by guests (if public)

**Step 3: Fetch Profile Data**
- **Location**: `backend/models/user.go` → `GetUserProfileByID()`
- **What happens**:
  - Executes complex SQL query that:
    1. Gets all user data from `users` table
    2. Counts followers: `SELECT COUNT(*) FROM follows WHERE followee_id = ? AND status = 'accepted'`
    3. Counts following: `SELECT COUNT(*) FROM follows WHERE follower_id = ? AND status = 'accepted'`
    4. Counts posts: `SELECT COUNT(*) FROM posts WHERE user_id = ?`
    5. Counts pending requests: `SELECT COUNT(*) FROM follows WHERE followee_id = ? AND status = 'pending'`
  - Returns complete user object with all counts

**Step 4: Check Follow Relationship**
- **What happens**:
  - If visitor is logged in and not the owner:
    - Checks if visitor follows the profile owner
    - Gets follow status: "none", "pending", "accepted", or "declined"

**Step 5: Apply Privacy Rules**
- **What happens**:
  - Determines if visitor can view full profile:
    - **Can view if**:
      - Profile is public (`is_public = true`), OR
      - Visitor is the owner, OR
      - Visitor has accepted follow relationship
    - **Cannot view if**:
      - Profile is private AND visitor is not owner AND not following

**Step 6: Hide Sensitive Data (if private)**
- **What happens**:
  - If `canView = false`:
    - Hides `aboutMe` (sets to `null`)
    - Hides `email` (always hidden from non-owners)
    - Hides all counts (followers, following, posts, pending) → Sets to 0

**Step 7: Build Response**
- **Response Structure**:
  ```json
  {
    "profile": {
      "id": 1,
      "firstName": "John",
      "lastName": "Doe",
      "email": "john@example.com",  // Only if owner
      "nickname": "john.doe",
      "aboutMe": "Hello world",     // Only if canView = true
      "avatarPath": "/uploads/avatars/...",
      "isPublic": true,
      "followersCount": 10,
      "followingCount": 5,
      "postsCount": 20,
      "pendingCount": 2
    },
    "context": {
      "isOwner": true,              // Is visitor the profile owner?
      "followStatus": "none",       // Follow relationship status
      "canView": true               // Can visitor see full profile?
    }
  }
  ```

#### Frontend Receives and Displays
- **Location**: `frontend/src/app/profile/page.tsx`
- **What happens**:
  1. Receives profile data from API
  2. Displays profile information:
     - Avatar (or default SVG with initials)
     - Name and nickname
     - About Me (if available)
     - Statistics (followers, following, posts)
  3. Shows different UI based on `context.isOwner`:
     - **If owner**: Shows "Edit Profile" button, settings, pending requests
     - **If visitor**: Shows "Follow" button (if not following)
  4. Fetches and displays user's posts in 3-column grid

### Updating Profile

#### Frontend Request
- **Location**: `frontend/src/components/EditProfileDialog.tsx`
- **What happens**:
  ```javascript
  PATCH /api/users/profile
  Headers: {
    'Content-Type': 'application/json',
    Cookie: session_token=abc123-def456-...
  }
  Body: {
    firstName: "John",
    lastName: "Doe",
    nickname: "new_nickname",
    aboutMe: "Updated about me text",
    avatar: "/uploads/avatars/..."
  }
  ```
  - **Note**: No user ID in URL - uses session to identify current user

#### Backend Process

**Step 1: Authenticate User**
- **What happens**:
  - Gets `currentUserID` from session cookie
  - If no session → Returns HTTP 401 (Unauthorized)

**Step 2: Validate Input**
- **What happens**:
  - If changing nickname → Checks if new nickname is available
  - If changing password → Verifies current password first

**Step 3: Update Database**
- **What happens**:
  - Builds dynamic SQL UPDATE query:
    ```sql
    UPDATE users 
    SET first_name = ?, last_name = ?, nickname = ?, about_me = ?, avatar = ?
    WHERE id = ?
    ```
  - Only updates fields that were provided (not null)
  - Uses `currentUserID` from session (ensures user can only update their own profile)

**Step 4: Return Updated Profile**
- **What happens**:
  - Fetches updated profile from database
  - Returns same structure as GET profile endpoint
  - Frontend refreshes to show updated data

### Avatar Upload

#### Frontend Process
- **Location**: `frontend/src/components/EditProfileDialog.tsx`
- **What happens**:
  1. User selects image file
  2. Frontend creates `FormData` object:
     ```javascript
     const formData = new FormData();
     formData.append('avatar', imageFile);
     ```
  3. Sends POST request:
     ```javascript
     POST /api/uploads/avatar
     Body: FormData (multipart/form-data)
     ```

#### Backend Process
- **Location**: `backend/controllers/upload.go` → `HandleUploadAvatar()`
- **What happens**:
  1. Authenticates user (gets `currentUserID` from session)
  2. Saves file to disk: `backend/uploads/avatars/YYYY/MM/filename.jpg`
  3. Updates user's `avatar` field in database with file path
  4. Returns file path: `/uploads/avatars/YYYY/MM/filename.jpg`

#### Frontend Displays Avatar
- **Location**: `frontend/src/lib/avatar.ts` → `getAvatarUrl()`
- **What happens**:
  - If user has avatar → Uses uploaded image
  - If no avatar → Generates SVG with user's initials
  - SVG uses global CSS variables for colors (adapts to theme)

---

## 🔐 Security Features

### Password Security
- **Never stored in plain text**: Always hashed with bcrypt
- **Cannot be recovered**: Hash is one-way (cannot reverse)
- **Strong validation**: Requires uppercase, lowercase, number, min 8 chars

### Session Security
- **HttpOnly cookies**: JavaScript cannot access (prevents XSS)
- **Unique UUIDs**: Each session has unique identifier
- **Expiry dates**: Sessions expire after set time
- **Database validation**: Every request validates session exists

### Privacy Protection
- **Email hidden**: Never exposed to non-owners
- **Private profiles**: Hide sensitive data from non-followers
- **Owner-only actions**: Only profile owner can edit their profile

### Authentication Required
- **Protected routes**: Cannot access without valid session
- **API endpoints**: Most endpoints require authentication
- **Session validation**: Every protected action validates session first

---

## 📊 Data Flow Summary

### Registration
```
User Input → Frontend Validation → Backend Validation → 
Password Hashing → Database Insert → Success Response → Auto-Login
```

### Login
```
User Credentials → Backend Lookup → Password Verification → 
Session Creation → Cookie Set → Success Response → Session Check
```

### Session Check
```
App Startup → GET /api/session → Cookie Sent → 
Backend Validation → User Data Returned → AuthContext Updated
```

### Profile View
```
Profile Request → Session Check → Database Query → 
Privacy Check → Data Filtering → Response → Frontend Display
```

### Profile Update
```
Update Request → Session Authentication → Input Validation → 
Database Update → Updated Data Returned → Frontend Refresh
```

---

## 🎯 Key Points for Auditors

1. **Passwords are NEVER stored in plain text** - Always hashed with bcrypt
2. **Sessions use secure cookies** - HttpOnly prevents JavaScript access
3. **Every request validates session** - No action without authentication
4. **Privacy is enforced** - Private profiles hide data from non-followers
5. **Email is protected** - Never exposed to non-owners
6. **Validation happens on both sides** - Frontend (UX) and Backend (Security)
7. **Default nicknames generated** - If user doesn't provide one
8. **Real-time availability checks** - Email and nickname checked before submission

---

## 🔍 Important Files Reference

### Frontend
- **Registration**: `frontend/src/components/AuthPage/RegisterWizard.tsx`
- **Login**: `frontend/src/components/AuthPage/LoginForm.tsx`
- **API Calls**: `frontend/src/lib/api/auth.ts`
- **Session Management**: `frontend/src/context/AuthContext.tsx`
- **Profile Page**: `frontend/src/app/profile/page.tsx`
- **Profile Edit**: `frontend/src/components/EditProfileDialog.tsx`

### Backend
- **Registration Handler**: `backend/controllers/auth.go` → `RegisterHandler()`
- **Login Handler**: `backend/controllers/auth.go` → `LoginHandler()`
- **Session Handler**: `backend/controllers/auth.go` → `GetSessionUser()`
- **Profile Handler**: `backend/controllers/profile.go` → `GetUserProfileHandler()`
- **User Model**: `backend/models/user.go`
- **Session Package**: `backend/pkg/db/session/session.go`

---

This system ensures secure authentication, proper session management, and privacy-respecting profile access throughout the application.
