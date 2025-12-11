package models

import (
	"database/sql"
	"errors"
	"fmt"
	"social-network-backend/backend/pkg/db"
	"strings"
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
	// Reactions
	LikesCount     int    `json:"likes_count"`
	DislikesCount  int    `json:"dislikes_count"`
	ViewerReaction string `json:"viewer_reaction,omitempty"`
	CommentsCount  int    `json:"comments_count"`
}

// Comment represents a comment on a post
type Comment struct {
	ID        int       `json:"id"`
	PostID    int       `json:"post_id"`
	UserID    int       `json:"user_id"`
	Content   string    `json:"content"`
	CreatedAt time.Time `json:"created_at"`
	// Denormalised author info for convenient display in frontend
	AuthorFirstName string `json:"author_first_name"`
	AuthorLastName  string `json:"author_last_name"`
}

// SetPostAllowedFollowers replaces the allow-list for a private post.
// It ensures only the post owner can modify the list and that each user is a valid
// accepted follower of the owner.
func SetPostAllowedFollowers(postID, ownerID int, followerIDs []int) error {
	// Verify the post belongs to the owner
	var postOwnerID int
	if err := db.DB.QueryRow(`SELECT user_id FROM posts WHERE id = ?`, postID).Scan(&postOwnerID); err != nil {
		return err
	}
	if postOwnerID != ownerID {
		return fmt.Errorf("forbidden: cannot modify allowed followers for another user's post")
	}

	// Clear existing allow-list entries for this post
	if _, err := db.DB.Exec(`DELETE FROM post_allowed_followers WHERE post_id = ?`, postID); err != nil {
		return err
	}

	if len(followerIDs) == 0 {
		return nil
	}

	// Insert new entries, but only for accepted followers
	for _, fid := range followerIDs {
		if fid == ownerID {
			// Owner always sees the post via GetPostByID logic; no need to store
			continue
		}

		var exists int
		// A follower is someone who follows the owner and was accepted
		if err := db.DB.QueryRow(`
			SELECT 1 FROM follows
			WHERE follower_id = ? AND followee_id = ? AND status = 'accepted'
			LIMIT 1
		`, fid, ownerID).Scan(&exists); err != nil {
			// If not an accepted follower, skip silently
			if errors.Is(err, sql.ErrNoRows) {
				continue
			}
			return err
		}

		if _, err := db.DB.Exec(`
			INSERT OR IGNORE INTO post_allowed_followers (post_id, user_id)
			VALUES (?, ?)
		`, postID, fid); err != nil {
			return err
		}
	}

	return nil
}

// DeletePost deletes a post owned by ownerID and all its comments
func DeletePost(postID, ownerID int) error {
	// Ensure the post belongs to the user
	res, err := db.DB.Exec(`DELETE FROM posts WHERE id = ? AND user_id = ?`, postID, ownerID)
	if err != nil {
		return err
	}
	rows, err := res.RowsAffected()
	if err != nil {
		return err
	}
	if rows == 0 {
		return sql.ErrNoRows
	}
	// ON DELETE CASCADE should take care of comments if FK is set up
	// If not, we can still explicitly delete comments for safety (no-op if none)
	_, _ = db.DB.Exec(`DELETE FROM comments WHERE post_id = ?`, postID)
	return nil
}

// DeleteComment deletes a comment owned by ownerID
func DeleteComment(commentID, ownerID int) error {
	res, err := db.DB.Exec(`DELETE FROM comments WHERE id = ? AND user_id = ?`, commentID, ownerID)
	if err != nil {
		return err
	}
	rows, err := res.RowsAffected()
	if err != nil {
		return err
	}
	if rows == 0 {
		return sql.ErrNoRows
	}
	return nil
}

// CreatePost inserts a new post into the database
func CreatePost(userID int, content, imagePath, visibility string) (*Post, error) {
	if visibility == "" {
		visibility = "public"
	}
	switch visibility {
	case "public", "followers", "private":
		// ok
	default:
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
	var viewerReaction sql.NullString

	// Fetch post plus reaction aggregates for this post
	err := db.DB.QueryRow(`
		SELECT
		  p.id,
		  p.user_id,
		  p.content,
		  p.image_path,
		  p.visibility,
		  p.created_at,
		  COALESCE(SUM(CASE WHEN pr.reaction = 'like' THEN 1 ELSE 0 END), 0) AS likes_count,
		  COALESCE(SUM(CASE WHEN pr.reaction = 'dislike' THEN 1 ELSE 0 END), 0) AS dislikes_count,
		  COALESCE(
		    MAX(CASE WHEN pr.user_id = ? THEN pr.reaction ELSE NULL END),
		    ''
		  ) AS viewer_reaction
		FROM posts p
		LEFT JOIN post_reactions pr ON pr.post_id = p.id
		WHERE p.id = ?
		GROUP BY p.id, p.user_id, p.content, p.image_path, p.visibility, p.created_at
	`, viewerID, postID).Scan(
		&p.ID,
		&p.UserID,
		&content,
		&imagePath,
		&p.Visibility,
		&p.CreatedAt,
		&p.LikesCount,
		&p.DislikesCount,
		&viewerReaction,
	)
	if err != nil {
		return nil, err
	}
	p.Content = content.String
	if imagePath.Valid {
		p.ImagePath = imagePath.String
	}
	if viewerReaction.Valid {
		p.ViewerReaction = viewerReaction.String
	}

	// Visibility check: author always sees; public always visible; followers/private have extra rules
	if p.UserID == viewerID || p.Visibility == "public" {
		return &p, nil
	}

	switch p.Visibility {
	case "followers":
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

	case "private":
		// Check explicit allow-list for this post
		var exists int
		err = db.DB.QueryRow(`
			SELECT 1 FROM post_allowed_followers
			WHERE post_id = ? AND user_id = ?
			LIMIT 1
		`, p.ID, viewerID).Scan(&exists)
		if err != nil {
			if errors.Is(err, sql.ErrNoRows) {
				return nil, fmt.Errorf("forbidden: post not visible to viewer")
			}
			return nil, err
		}
		return &p, nil
	}

	// Fallback: unknown visibility, deny
	return nil, fmt.Errorf("forbidden: post not visible to viewer")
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
		SELECT
		  p.id,
		  p.user_id,
		  p.content,
		  p.image_path,
		  p.visibility,
		  p.created_at,
		  COALESCE(SUM(CASE WHEN pr.reaction = 'like' THEN 1 ELSE 0 END), 0) AS likes_count,
		  COALESCE(SUM(CASE WHEN pr.reaction = 'dislike' THEN 1 ELSE 0 END), 0) AS dislikes_count,
		  COALESCE(
		    MAX(CASE WHEN pr.user_id = ? THEN pr.reaction ELSE NULL END),
		    ''
		  ) AS viewer_reaction,
		  COALESCE(c.comment_count, 0) AS comments_count
		FROM posts p
		LEFT JOIN follows f
		  ON f.follower_id = ? AND f.followee_id = p.user_id AND f.status = 'accepted'
		LEFT JOIN post_allowed_followers paf
		  ON paf.post_id = p.id AND paf.user_id = ?
		LEFT JOIN post_reactions pr ON pr.post_id = p.id
		LEFT JOIN (
			SELECT post_id, COUNT(*) AS comment_count
			FROM comments
			GROUP BY post_id
		) c ON c.post_id = p.id
		WHERE p.visibility = 'public'
		   OR p.user_id = ?
		   OR (p.visibility = 'followers' AND f.id IS NOT NULL)
		   OR (p.visibility = 'private' AND paf.user_id IS NOT NULL)
		GROUP BY p.id, p.user_id, p.content, p.image_path, p.visibility, p.created_at, c.comment_count
		ORDER BY p.created_at DESC
		LIMIT ? OFFSET ?
	`, viewerID, viewerID, viewerID, viewerID, limit, offset)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	posts := make([]Post, 0, limit)
	for rows.Next() {
		var p Post
		var content sql.NullString
		var imagePath sql.NullString
		var viewerReaction sql.NullString
		var commentsCount int
		if err := rows.Scan(&p.ID, &p.UserID, &content, &imagePath, &p.Visibility, &p.CreatedAt, &p.LikesCount, &p.DislikesCount, &viewerReaction, &commentsCount); err != nil {
			return nil, err
		}
		p.Content = content.String
		if imagePath.Valid {
			p.ImagePath = imagePath.String
		}
		if viewerReaction.Valid {
			p.ViewerReaction = viewerReaction.String
		}
		p.CommentsCount = commentsCount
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

	var rows *sql.Rows
	var err error
	if viewerID == targetUserID {
		// Author viewing their own posts: no visibility filter, but include reactions
		rows, err = db.DB.Query(`
			SELECT
			  p.id,
			  p.user_id,
			  p.content,
			  p.image_path,
			  p.visibility,
			  p.created_at,
			  COALESCE(SUM(CASE WHEN pr.reaction = 'like' THEN 1 ELSE 0 END), 0) AS likes_count,
			  COALESCE(SUM(CASE WHEN pr.reaction = 'dislike' THEN 1 ELSE 0 END), 0) AS dislikes_count,
			  COALESCE(
			    MAX(CASE WHEN pr.user_id = ? THEN pr.reaction ELSE NULL END),
			    ''
			  ) AS viewer_reaction
			FROM posts p
			LEFT JOIN post_reactions pr ON pr.post_id = p.id
			WHERE p.user_id = ?
			GROUP BY p.id, p.user_id, p.content, p.image_path, p.visibility, p.created_at
			ORDER BY p.created_at DESC
			LIMIT ? OFFSET ?
		`, viewerID, targetUserID, limit, offset)
	} else {
		// Others viewing user's posts: apply visibility filters and include reactions
		rows, err = db.DB.Query(`
			SELECT
			  p.id,
			  p.user_id,
			  p.content,
			  p.image_path,
			  p.visibility,
			  p.created_at,
			  COALESCE(SUM(CASE WHEN pr.reaction = 'like' THEN 1 ELSE 0 END), 0) AS likes_count,
			  COALESCE(SUM(CASE WHEN pr.reaction = 'dislike' THEN 1 ELSE 0 END), 0) AS dislikes_count,
			  COALESCE(
			    MAX(CASE WHEN pr.user_id = ? THEN pr.reaction ELSE NULL END),
			    ''
			  ) AS viewer_reaction
			FROM posts p
			LEFT JOIN follows f
			  ON f.follower_id = ? AND f.followee_id = p.user_id AND f.status = 'accepted'
			LEFT JOIN post_allowed_followers paf
			  ON paf.post_id = p.id AND paf.user_id = ?
			LEFT JOIN post_reactions pr ON pr.post_id = p.id
			WHERE p.user_id = ? AND (
			      p.visibility = 'public'
			   OR (p.visibility = 'followers' AND f.id IS NOT NULL)
			   OR (p.visibility = 'private' AND paf.user_id IS NOT NULL)
			)
			GROUP BY p.id, p.user_id, p.content, p.image_path, p.visibility, p.created_at
			ORDER BY p.created_at DESC
			LIMIT ? OFFSET ?
		`, viewerID, viewerID, viewerID, targetUserID, limit, offset)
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
		var viewerReaction sql.NullString
		if err := rows.Scan(&p.ID, &p.UserID, &content, &imagePath, &p.Visibility, &p.CreatedAt, &p.LikesCount, &p.DislikesCount, &viewerReaction); err != nil {
			return nil, err
		}
		p.Content = content.String
		if imagePath.Valid {
			p.ImagePath = imagePath.String
		}
		if viewerReaction.Valid {
			p.ViewerReaction = viewerReaction.String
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
        SELECT c.id, c.post_id, c.user_id, c.content, c.created_at,
               u.first_name, u.last_name
        FROM comments c
        JOIN users u ON c.user_id = u.id
        WHERE c.id = ?
    `, id64).Scan(&c.ID, &c.PostID, &c.UserID, &c.Content, &c.CreatedAt, &c.AuthorFirstName, &c.AuthorLastName)
	if err != nil {
		return nil, err
	}
	return &c, nil
}

// SetPostReaction sets or clears a reaction (like/dislike) for a post by a user.
// reaction must be "like", "dislike", or ""/"none" to clear.
func SetPostReaction(postID, userID int, reaction string) error {
	reaction = strings.ToLower(strings.TrimSpace(reaction))
	if reaction == "" || reaction == "none" {
		// Clear any existing reaction
		_, err := db.DB.Exec(`DELETE FROM post_reactions WHERE post_id = ? AND user_id = ?`, postID, userID)
		return err
	}
	if reaction != "like" && reaction != "dislike" {
		return fmt.Errorf("invalid reaction: %s", reaction)
	}
	// Upsert pattern for SQLite: try update, if no rows then insert
	res, err := db.DB.Exec(`
		UPDATE post_reactions
		SET reaction = ?, created_at = CURRENT_TIMESTAMP
		WHERE post_id = ? AND user_id = ?
	`, reaction, postID, userID)
	if err != nil {
		return err
	}
	rows, err := res.RowsAffected()
	if err != nil {
		return err
	}
	if rows == 0 {
		_, err = db.DB.Exec(`
			INSERT INTO post_reactions (post_id, user_id, reaction)
			VALUES (?, ?, ?)
		`, postID, userID, reaction)
		return err
	}
	return nil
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
        SELECT c.id, c.post_id, c.user_id, c.content, c.created_at,
               u.first_name, u.last_name
        FROM comments c
        JOIN users u ON c.user_id = u.id
        WHERE c.post_id = ?
        ORDER BY c.created_at DESC
        LIMIT ? OFFSET ?
    `, postID, limit, offset)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := make([]Comment, 0, limit)
	for rows.Next() {
		var c Comment
		if err := rows.Scan(&c.ID, &c.PostID, &c.UserID, &c.Content, &c.CreatedAt, &c.AuthorFirstName, &c.AuthorLastName); err != nil {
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
