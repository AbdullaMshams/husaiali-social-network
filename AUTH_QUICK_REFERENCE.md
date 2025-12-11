# Authentication & Profile - Quick Reference for Audit

## 🚀 Quick Overview

### Registration Flow (Simple)
1. User fills form → Frontend validates → Backend validates → Password hashed → Saved to DB → Auto-login

### Login Flow (Simple)
1. User enters email/password → Backend finds user → Verifies password → Creates session → Sets cookie → User logged in

### Session Management (Simple)
1. Cookie stored in browser → Sent with every request → Backend validates → Returns user data → App knows who's logged in

### Profile Pages (Simple)
1. Request profile → Backend checks privacy → Returns data (filtered if private) → Frontend displays

---

## 📝 Registration - Step by Step

### What User Sees
- 3-step form: Personal Info → Nickname → About Me

### What Happens Behind the Scenes

**Step 1: User Clicks "Next" on Step 1**
- Frontend validates: email format, password strength, age
- Frontend calls: `GET /api/users/check-email?email=...`
- Backend checks: Does email exist in database?
- If taken → Error shown, cannot proceed
- If available → Moves to Step 2

**Step 2: User Clicks "Next" on Step 2**
- If nickname provided:
  - Frontend calls: `GET /api/users/check-nickname?nickname=...`
  - Backend checks: Is nickname available?
  - If taken → Error shown
  - If available → Moves to Step 3

**Step 3: User Clicks "Create Account"**
- If no nickname → Frontend generates one (e.g., "john.doe", "john.doe1" if taken)
- Frontend sends: `POST /api/register` with all form data
- Backend:
  1. Validates all fields again (double-check)
  2. Checks email uniqueness
  3. Hashes password (bcrypt - one-way, secure)
  4. Saves to database
  5. Returns success
- Frontend:
  1. Receives success
  2. Auto-logs user in (calls login API)
  3. Redirects to home page

---

## 🔐 Login - Step by Step

### What User Sees
- Email and password fields
- "Sign In" button

### What Happens Behind the Scenes

**User Clicks "Sign In"**
1. Frontend validates: email format, fields not empty
2. Frontend sends: `POST /api/login` with email and password
3. Backend:
   - Finds user by email in database
   - Compares password hash with entered password (bcrypt)
   - If wrong → Returns 401 error
   - If correct:
     - Creates session (generates UUID, sets 24-hour expiry)
     - Saves session to database
     - Sets cookie in response (name: `session_token`, value: UUID)
4. Frontend:
   - Receives success response
   - Cookie automatically stored by browser
   - Calls `GET /api/session` to verify
   - Redirects to home page

---

## 🍪 Session Management - How It Works

### What is a Session Cookie?
- A small piece of data stored in browser
- Contains: Unique ID (UUID) that links to user in database
- Name: `session_token`
- Security: HttpOnly (JavaScript cannot read it)

### How Sessions Are Used

**Every Time App Loads:**
1. Frontend calls: `GET /api/session`
2. Browser automatically sends `session_token` cookie
3. Backend:
   - Reads cookie
   - Looks up session in database
   - Checks if expired
   - Gets user data
   - Returns user info
4. Frontend stores user in `AuthContext`
5. App knows if user is logged in

**Every API Call:**
1. Frontend makes request with `credentials: 'include'`
2. Browser automatically sends `session_token` cookie
3. Backend uses `GetAuthenticatedUserID()` to:
   - Get cookie
   - Look up session
   - Return user ID
4. Backend knows which user made the request

**Logout:**
1. Frontend calls: `POST /api/logout`
2. Backend:
   - Deletes session from database
   - Clears cookie (sets to empty, expires in past)
3. User is logged out

---

## 👤 Profile Pages - How They Work

### Getting Profile Data

**Request:**
```
GET /api/users/profile/1
Cookie: session_token=abc123...
```

**Backend Process:**
1. Extracts profile ID from URL (1)
2. Gets current user from session cookie (who is viewing?)
3. Fetches profile data from database (with counts: followers, following, posts)
4. Checks follow relationship (if visitor is logged in)
5. Applies privacy rules:
   - Can view if: Public OR Owner OR Following
   - Cannot view if: Private AND Not Owner AND Not Following
6. Hides sensitive data if cannot view:
   - About Me → null
   - Email → "" (always hidden from non-owners)
   - Counts → 0
7. Returns profile + context (isOwner, followStatus, canView)

**Response:**
```json
{
  "profile": {
    "id": 1,
    "firstName": "John",
    "lastName": "Doe",
    "nickname": "john.doe",
    "aboutMe": "Hello",  // Only if canView = true
    "followersCount": 10,
    "followingCount": 5,
    "postsCount": 20
  },
  "context": {
    "isOwner": false,
    "followStatus": "accepted",
    "canView": true
  }
}
```

### Updating Profile

**Request:**
```
PATCH /api/users/profile
Cookie: session_token=abc123...
Body: {
  firstName: "John",
  nickname: "new_nickname"
}
```

**Backend Process:**
1. Gets current user from session (ensures user can only edit their own profile)
2. Validates input (e.g., nickname availability if changed)
3. Updates database (only fields provided)
4. Returns updated profile

---

## 🔑 Key Security Points

1. **Passwords**: Always hashed with bcrypt, never stored in plain text
2. **Sessions**: Stored in database, validated on every request
3. **Cookies**: HttpOnly (JavaScript cannot access - prevents XSS)
4. **Privacy**: Private profiles hide data from non-followers
5. **Email**: Never exposed to non-owners
6. **Authentication**: Required for all protected actions
7. **Validation**: Both frontend (UX) and backend (security)

---

## 📂 Important Endpoints

### Authentication
- `POST /api/register` - Create new account
- `POST /api/login` - Log in user
- `POST /api/logout` - Log out user
- `GET /api/session` - Get current user from session

### Validation
- `GET /api/users/check-email?email=...` - Check if email available
- `GET /api/users/check-nickname?nickname=...` - Check if nickname available

### Profile
- `GET /api/users/profile/{id}` - Get user profile
- `PATCH /api/users/profile` - Update own profile
- `POST /api/uploads/avatar` - Upload avatar image

---

## 💡 Common Questions & Answers

**Q: How does the app know if a user is logged in?**
A: On app startup, it calls `GET /api/session`. The browser automatically sends the `session_token` cookie. Backend validates it and returns user data if valid.

**Q: How is password security handled?**
A: Passwords are hashed with bcrypt before storing. When logging in, the entered password is compared with the hash. The original password cannot be recovered.

**Q: How does session security work?**
A: Each session has a unique UUID stored in database. The cookie is HttpOnly (JavaScript cannot read it). Every request validates the session exists and hasn't expired.

**Q: How does profile privacy work?**
A: Backend checks if profile is public, if visitor is owner, or if visitor follows the user. If none are true, sensitive data is hidden (set to null or 0).

**Q: Can users see other users' emails?**
A: No. Email is only returned to the profile owner. For all other users, email is set to empty string in the response.

**Q: What happens if session expires?**
A: Backend checks expiry time. If expired, session is deleted and cookie is cleared. User must log in again.

**Q: How is default nickname generated?**
A: Format: `firstname.lastname`. If taken, adds number: `firstname.lastname1`, `firstname.lastname2`, etc. Keeps checking until finds available one.

---

## 🎯 For Your Presentation

### Start with the Big Picture
1. **Registration**: User creates account → Data validated → Password hashed → Saved → Auto-login
2. **Login**: User enters credentials → Backend verifies → Session created → Cookie set → User logged in
3. **Session**: Cookie stored → Sent with requests → Backend validates → User identified
4. **Profile**: Request profile → Privacy checked → Data filtered → Displayed

### Emphasize Security
- Passwords never stored in plain text
- Sessions validated on every request
- Privacy enforced at backend level
- Email protected from non-owners

### Show the Flow
- Frontend → Backend → Database → Backend → Frontend
- Every step validates and secures data
- Privacy rules applied before sending data

---

This quick reference should help you explain the system clearly to auditors!
