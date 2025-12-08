-- Remove index
DROP INDEX IF EXISTS idx_follows_followed_id;

-- Remove followed_id column
-- Note: SQLite doesn't support DROP COLUMN directly, so we'll create a new table
CREATE TABLE follows_new (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  follower_id INTEGER NOT NULL,
  followee_id INTEGER NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','accepted','declined')),
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE(follower_id, followee_id),
  FOREIGN KEY(follower_id) REFERENCES users(id) ON DELETE CASCADE,
  FOREIGN KEY(followee_id) REFERENCES users(id) ON DELETE CASCADE
);

-- Copy data
INSERT INTO follows_new SELECT id, follower_id, followee_id, status, created_at, updated_at FROM follows;

-- Drop old table and rename new one
DROP TABLE follows;
ALTER TABLE follows_new RENAME TO follows;

-- Recreate indexes
CREATE INDEX IF NOT EXISTS idx_follows_follower_id ON follows(follower_id);
CREATE INDEX IF NOT EXISTS idx_follows_followee_id ON follows(followee_id);
