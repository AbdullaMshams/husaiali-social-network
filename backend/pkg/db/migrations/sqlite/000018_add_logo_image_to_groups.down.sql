-- SQLite doesn't support DROP COLUMN directly, so we recreate the table
CREATE TABLE groups_backup (
    id INTEGER PRIMARY KEY,
    owner_id INTEGER NOT NULL,
    title TEXT NOT NULL,
    description TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    cover_image TEXT,
    FOREIGN KEY(owner_id) REFERENCES users(id) ON DELETE SET NULL
);

INSERT INTO groups_backup SELECT id, owner_id, title, description, created_at, cover_image FROM groups;

DROP TABLE groups;

ALTER TABLE groups_backup RENAME TO groups;

CREATE INDEX IF NOT EXISTS idx_groups_owner_id ON groups(owner_id);
