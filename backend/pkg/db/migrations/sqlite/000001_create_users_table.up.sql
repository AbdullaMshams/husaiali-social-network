<<<<<<< HEAD
-- Drop tables if they exist (for safe re-runs during development)
-- You may remove these in a production environment if you prefer.
DROP TABLE IF EXISTS sessions;
DROP TABLE IF EXISTS users;


--  Users table
CREATE TABLE users (
   id INTEGER PRIMARY KEY AUTOINCREMENT, --id well be auto incremented here
    email TEXT UNIQUE NOT NULL,
    password_hash TEXT NOT NULL, 
    first_name TEXT NOT NULL,
    last_name TEXT NOT NULL,
    date_of_birth DATE NOT NULL,
    nickname TEXT,
    about_me TEXT,
    avatar TEXT, -- Assuming this will store the file path or URL
    is_public INTEGER DEFAULT 1, -- 1 for Public, 0 for Private
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
=======
CREATE TABLE IF NOT EXISTS users (
id INTEGER PRIMARY KEY,
email TEXT UNIQUE NOT NULL,
password TEXT NOT NULL,
first_name TEXT NOT NULL,
last_name TEXT NOT NULL,
dob DATE NOT NULL,
avatar TEXT,
nickname TEXT,
about_me TEXT,
is_public INTEGER DEFAULT 1,
created_at DATETIME DEFAULT CURRENT_TIMESTAMP
>>>>>>> origin/feature/followers
);


--  Sessions table for authentication 
CREATE TABLE sessions (
    uuid TEXT PRIMARY KEY, 
    user_id TEXT NOT NULL,
    expiry DATETIME NOT NULL,
    
    
    FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE
);


--  indices for fast lookups

CREATE INDEX idx_users_email ON users(email);
CREATE INDEX idx_sessions_user_id ON sessions(user_id);