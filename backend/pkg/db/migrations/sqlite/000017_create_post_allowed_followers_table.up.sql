-- Create table mapping posts to explicitly allowed followers for "private" visibility posts
CREATE TABLE IF NOT EXISTS post_allowed_followers (
    post_id    INTEGER NOT NULL,
    user_id    INTEGER NOT NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,

    PRIMARY KEY (post_id, user_id),
    FOREIGN KEY (post_id) REFERENCES posts(id) ON DELETE CASCADE,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);
