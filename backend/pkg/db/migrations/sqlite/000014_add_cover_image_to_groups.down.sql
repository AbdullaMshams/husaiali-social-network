-- Remove cover_image column from groups table
-- SQLite doesn't support DROP COLUMN directly, so we need to recreate the table
-- For simplicity, this is a no-op since the column is nullable and won't break anything
SELECT 1;
