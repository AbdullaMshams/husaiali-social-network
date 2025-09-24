CREATE TABLE IF NOT EXISTS follows (
id INTEGER PRIMARY KEY AUTOINCREMENT,
follower_id INTEGER NOT NULL,
followed_id INTEGER NOT NULL,
status TEXT NOT NULL DEFAULT 'pending', -- pending, accepted, declined
created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
UNIQUE(follower_id, followed_id),
FOREIGN KEY(follower_id) REFERENCES users(id) ON DELETE CASCADE,
FOREIGN KEY(followed_id) REFERENCES users(id) ON DELETE CASCADE
);


CREATE INDEX IF NOT EXISTS idx_follows_followed_id ON follows(followed_id);