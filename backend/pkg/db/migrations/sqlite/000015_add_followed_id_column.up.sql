-- Add followed_id column to follows table
ALTER TABLE follows ADD COLUMN followed_id INTEGER;

-- Copy data from followee_id to followed_id
UPDATE follows SET followed_id = followee_id;

-- Create index for the new column
CREATE INDEX IF NOT EXISTS idx_follows_followed_id ON follows(followed_id);
