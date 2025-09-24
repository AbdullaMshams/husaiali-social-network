CREATE TABLE IF NOT EXISTS notifications (
id INTEGER PRIMARY KEY AUTOINCREMENT,
user_id INTEGER NOT NULL, -- who receives
actor_id INTEGER, -- who triggered it (nullable)
type TEXT NOT NULL, -- e.g., follow_request, group_invite, event_created
payload TEXT, -- json blob with details (small)
is_read INTEGER DEFAULT 0,
created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE,
FOREIGN KEY(actor_id) REFERENCES users(id) ON DELETE SET NULL
);


CREATE INDEX IF NOT EXISTS idx_notifications_user_id ON notifications(user_id);