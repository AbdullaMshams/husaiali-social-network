package models

import (
    "database/sql"
    "errors"
    "fmt"
    "social-network-backend/backend/pkg/db"
    "time"
)

// Post represents a user post
type Post struct {
    ID         int       `json:"id"`
    UserID     int       `json:"user_id"`
    Content    string    `json:"content"`
    ImagePath  string    `json:"image_path,omitempty"`
    Visibility string    `json:"visibility"`
    CreatedAt  time.Time `json:"created_at"`
}

// Comment represents a comment on a post
type Comment struct {
    ID        int       `json:"id"`
    PostID    int       `json:"post_id"`
    UserID    int       `json:"user_id"`
    Content   string    `json:"content"`
    CreatedAt time.Time `json:"created_at"`
}

// CreatePost inserts a new post into the database
func CreatePost(userID int, content, imagePath, visibility string) (*Post, error) {
    if visibility == "" {
        visibility = "public"
    }
    if visibility != "public" && visibility != "followers" {
        return nil, fmt.Errorf("invalid visibility: %s", visibility)
    }

    res, err := db.DB.Exec(`
        INSERT INTO posts (user_id, content, image_path, visibility)
        VALUES (?, ?, ?, ?)
    `, userID, nullIfEmpty(content), nullIfEmpty(imagePath), visibility)
    if err != nil {
        return nil, err
    }
    id64, err := res.LastInsertId()
    if err != nil {
        return nil, err
    }
    return GetPostByID(int(id64), userID)
}

// GetPostByID fetches a single post and enforces visibility for viewerID
func GetPostByID(postID int, viewerID int) (*Post, error) {
    var p Post
    var content sql.NullString
    var imagePath sql.NullString

    // Fetch author and post first
    err := db.DB.QueryRow(`
        SELECT id, user_id, content, image_path, visibility, created_at
        FROM posts WHERE id = ?
    `, postID).Scan(&p.ID, &p.UserID, &content, &imagePath, &p.Visibility, &p.CreatedAt)
    if err != nil {
        return nil, err
    }
    p.Content = content.String
    if imagePath.Valid {
        p.ImagePath = imagePath.String
    }

    // Visibility check: author always sees; public always visible; followers requires accepted relation
    if p.UserID == viewerID || p.Visibility == "public" {
        return &p, nil
    }

    // Check accepted follow (viewer follows author)
    var exists int
    err = db.DB.QueryRow(`
        SELECT 1 FROM follows
        WHERE follower_id = ? AND followee_id = ? AND status = 'accepted'
        LIMIT 1
    `, viewerID, p.UserID).Scan(&exists)
    if err != nil {
        if errors.Is(err, sql.ErrNoRows) {
            return nil, fmt.Errorf("forbidden: post not visible to viewer")
        }
        return nil, err
    }

    return &p, nil
}

// ListFeed returns posts visible to viewerID ordered by newest first
func ListFeed(viewerID, limit, offset int) ([]Post, error) {
    if limit <= 0 || limit > 100 {
        limit = 20
    }
    if offset < 0 {
        offset = 0
    }

    rows, err := db.DB.Query(`
        SELECT p.id, p.user_id, p.content, p.image_path, p.visibility, p.created_at
        FROM posts p
        LEFT JOIN follows f
          ON f.follower_id = ? AND f.followee_id = p.user_id AND f.status = 'accepted'
        WHERE p.visibility = 'public'
           OR p.user_id = ?
           OR (p.visibility = 'followers' AND f.id IS NOT NULL)
        ORDER BY p.created_at DESC
        LIMIT ? OFFSET ?
    `, viewerID, viewerID, limit, offset)
    if err != nil {
        return nil, err
    }
    defer rows.Close()

    posts := make([]Post, 0, limit)
    for rows.Next() {
        var p Post
        var content sql.NullString
        var imagePath sql.NullString
        if err := rows.Scan(&p.ID, &p.UserID, &content, &imagePath, &p.Visibility, &p.CreatedAt); err != nil {
            return nil, err
        }
        p.Content = content.String
        if imagePath.Valid {
            p.ImagePath = imagePath.String
        }
        posts = append(posts, p)
    }
    return posts, nil
}

// ListUserPosts returns posts for a user visible to viewerID
func ListUserPosts(targetUserID, viewerID, limit, offset int) ([]Post, error) {
    if limit <= 0 || limit > 100 {
        limit = 20
    }
    if offset < 0 {
        offset = 0
    }

    // If viewer is author, show all their posts
    baseQuery := `
        SELECT p.id, p.user_id, p.content, p.image_path, p.visibility, p.created_at
        FROM posts p
        WHERE p.user_id = ?
    `

    var rows *sql.Rows
    var err error
    if viewerID == targetUserID {
        rows, err = db.DB.Query(baseQuery+" ORDER BY p.created_at DESC LIMIT ? OFFSET ?", targetUserID, limit, offset)
    } else {
        // Otherwise filter by visibility
        rows, err = db.DB.Query(`
            SELECT p.id, p.user_id, p.content, p.image_path, p.visibility, p.created_at
            FROM posts p
            LEFT JOIN follows f
              ON f.follower_id = ? AND f.followee_id = p.user_id AND f.status = 'accepted'
            WHERE p.user_id = ? AND (
                  p.visibility = 'public'
               OR (p.visibility = 'followers' AND f.id IS NOT NULL)
            )
            ORDER BY p.created_at DESC
            LIMIT ? OFFSET ?
        `, viewerID, targetUserID, limit, offset)
    }
    if err != nil {
        return nil, err
    }
    defer rows.Close()

    posts := make([]Post, 0, limit)
    for rows.Next() {
        var p Post
        var content sql.NullString
        var imagePath sql.NullString
        if err := rows.Scan(&p.ID, &p.UserID, &content, &imagePath, &p.Visibility, &p.CreatedAt); err != nil {
            return nil, err
        }
        p.Content = content.String
        if imagePath.Valid {
            p.ImagePath = imagePath.String
        }
        posts = append(posts, p)
    }
    return posts, nil
}

// AddComment inserts a new comment
func AddComment(postID, userID int, content string) (*Comment, error) {
    // Basic check
    if content == "" {
        return nil, errors.New("content cannot be empty")
    }

    res, err := db.DB.Exec(`
        INSERT INTO comments (post_id, user_id, content)
        VALUES (?, ?, ?)
    `, postID, userID, content)
    if err != nil {
        return nil, err
    }
    id64, err := res.LastInsertId()
    if err != nil {
        return nil, err
    }
    var c Comment
    err = db.DB.QueryRow(`
        SELECT id, post_id, user_id, content, created_at FROM comments WHERE id = ?
    `, id64).Scan(&c.ID, &c.PostID, &c.UserID, &c.Content, &c.CreatedAt)
    if err != nil {
        return nil, err
    }
    return &c, nil
}

// ListComments lists comments for a post (newest first)
func ListComments(postID, limit, offset int) ([]Comment, error) {
    if limit <= 0 || limit > 100 {
        limit = 20
    }
    if offset < 0 {
        offset = 0
    }
    rows, err := db.DB.Query(`
        SELECT id, post_id, user_id, content, created_at
        FROM comments
        WHERE post_id = ?
        ORDER BY created_at DESC
        LIMIT ? OFFSET ?
    `, postID, limit, offset)
    if err != nil {
        return nil, err
    }
    defer rows.Close()
    out := make([]Comment, 0, limit)
    for rows.Next() {
        var c Comment
        if err := rows.Scan(&c.ID, &c.PostID, &c.UserID, &c.Content, &c.CreatedAt); err != nil {
            return nil, err
        }
        out = append(out, c)
    }
    return out, nil
}

func nullIfEmpty(s string) interface{} {
    if s == "" {
        return nil
    }
    return s
}
