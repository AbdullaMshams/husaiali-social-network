package models

import (
	"database/sql"
	"errors"
	"fmt"
	"social-network-backend/backend/pkg/db"
)

// GroupPost represents a post inside a group chat
// Visible only to group members
//
// LikesCount and ViewerReaction are denormalised / aggregated fields
// populated by list/get queries.
type GroupPost struct {
	ID             int    `json:"id"`
	GroupID        int    `json:"group_id"`
	UserID         int    `json:"user_id"`
	Content        string `json:"content"`
	ImagePath      string `json:"image_path,omitempty"`
	CreatedAt      string `json:"created_at"`
	LikesCount     int    `json:"likes_count"`
	ViewerReaction string `json:"viewer_reaction,omitempty"`
}

// GroupPostComment represents a comment on a group post
type GroupPostComment struct {
	ID              int    `json:"id"`
	GroupPostID     int    `json:"group_post_id"`
	UserID          int    `json:"user_id"`
	Content         string `json:"content"`
	CreatedAt       string `json:"created_at"`
	AuthorFirstName string `json:"author_first_name"`
	AuthorLastName  string `json:"author_last_name"`
}

// helper: check if a user is a member of a group
func isGroupMember(groupID, userID int) (bool, error) {
	var count int
	err := db.DB.QueryRow(`
		SELECT COUNT(*) FROM group_members
		WHERE group_id = ? AND user_id = ?
	`, groupID, userID).Scan(&count)
	if err != nil {
		return false, err
	}
	return count > 0, nil
}

// CreateGroupPost inserts a new post in a group, only if author is a member
func CreateGroupPost(groupID, userID int, content, imagePath string) (*GroupPost, error) {
	member, err := isGroupMember(groupID, userID)
	if err != nil {
		return nil, err
	}
	if !member {
		return nil, fmt.Errorf("forbidden: user is not a member of this group")
	}

	res, err := db.DB.Exec(`
		INSERT INTO group_posts (group_id, user_id, content, image_path)
		VALUES (?, ?, ?, ?)
	`, groupID, userID, content, nullIfEmpty(imagePath))
	if err != nil {
		return nil, err
	}
	id64, err := res.LastInsertId()
	if err != nil {
		return nil, err
	}
	return GetGroupPostByID(int(id64), userID)
}

// GetGroupPostByID fetches a single group post, enforcing membership for viewerID
func GetGroupPostByID(postID int, viewerID int) (*GroupPost, error) {
	var p GroupPost
	var imagePath sql.NullString

	// Join with groups to know group_id and validate membership
	err := db.DB.QueryRow(`
		SELECT gp.id, gp.group_id, gp.user_id, gp.content, gp.image_path, gp.created_at
		FROM group_posts gp
		WHERE gp.id = ?
	`, postID).Scan(&p.ID, &p.GroupID, &p.UserID, &p.Content, &imagePath, &p.CreatedAt)
	if err != nil {
		return nil, err
	}
	if imagePath.Valid {
		p.ImagePath = imagePath.String
	}

	member, err := isGroupMember(p.GroupID, viewerID)
	if err != nil {
		return nil, err
	}
	if !member {
		return nil, fmt.Errorf("forbidden: post not visible to viewer")
	}

	// Aggregate reactions
	var likes int
	var viewerReaction sql.NullString
	if err := db.DB.QueryRow(`
		SELECT
		  COALESCE(SUM(CASE WHEN reaction = 'like' THEN 1 ELSE 0 END), 0) AS likes_count,
		  COALESCE(MAX(CASE WHEN user_id = ? THEN reaction ELSE NULL END), '') AS viewer_reaction
		FROM group_post_reactions
		WHERE group_post_id = ?
	`, viewerID, p.ID).Scan(&likes, &viewerReaction); err != nil && !errors.Is(err, sql.ErrNoRows) {
		return nil, err
	}
	p.LikesCount = likes
	if viewerReaction.Valid {
		p.ViewerReaction = viewerReaction.String
	}

	return &p, nil
}

// ListGroupPosts returns posts for a group visible to viewerID (members only)
func ListGroupPosts(groupID, viewerID, limit, offset int) ([]GroupPost, error) {
	member, err := isGroupMember(groupID, viewerID)
	if err != nil {
		return nil, err
	}
	if !member {
		return nil, fmt.Errorf("forbidden: group posts not visible to viewer")
	}

	if limit <= 0 || limit > 100 {
		limit = 20
	}
	if offset < 0 {
		offset = 0
	}

	rows, err := db.DB.Query(`
		SELECT
		  gp.id,
		  gp.group_id,
		  gp.user_id,
		  gp.content,
		  gp.image_path,
		  gp.created_at,
		  COALESCE(SUM(CASE WHEN gpr.reaction = 'like' THEN 1 ELSE 0 END), 0) AS likes_count,
		  COALESCE(
		    MAX(CASE WHEN gpr.user_id = ? THEN gpr.reaction ELSE NULL END),
		    ''
		  ) AS viewer_reaction
		FROM group_posts gp
		LEFT JOIN group_post_reactions gpr ON gpr.group_post_id = gp.id
		WHERE gp.group_id = ?
		GROUP BY gp.id, gp.group_id, gp.user_id, gp.content, gp.image_path, gp.created_at
		ORDER BY gp.created_at DESC
		LIMIT ? OFFSET ?
	`, viewerID, groupID, limit, offset)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	posts := make([]GroupPost, 0, limit)
	for rows.Next() {
		var p GroupPost
		var imagePath sql.NullString
		var viewerReaction sql.NullString
		if err := rows.Scan(&p.ID, &p.GroupID, &p.UserID, &p.Content, &imagePath, &p.CreatedAt, &p.LikesCount, &viewerReaction); err != nil {
			return nil, err
		}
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

// AddGroupPostComment inserts a new comment for a group post (member only)
func AddGroupPostComment(postID, userID int, content string) (*GroupPostComment, error) {
	if content == "" {
		return nil, fmt.Errorf("content cannot be empty")
	}

	// Ensure user is member of the group that owns this post
	var groupID int
	if err := db.DB.QueryRow(`SELECT group_id FROM group_posts WHERE id = ?`, postID).Scan(&groupID); err != nil {
		return nil, err
	}
	member, err := isGroupMember(groupID, userID)
	if err != nil {
		return nil, err
	}
	if !member {
		return nil, fmt.Errorf("forbidden: cannot comment in a group you're not a member of")
	}

	res, err := db.DB.Exec(`
		INSERT INTO group_post_comments (group_post_id, user_id, content)
		VALUES (?, ?, ?)
	`, postID, userID, content)
	if err != nil {
		return nil, err
	}
	id64, err := res.LastInsertId()
	if err != nil {
		return nil, err
	}

	var c GroupPostComment
	if err := db.DB.QueryRow(`
		SELECT c.id, c.group_post_id, c.user_id, c.content, c.created_at,
		       u.first_name, u.last_name
		FROM group_post_comments c
		JOIN users u ON c.user_id = u.id
		WHERE c.id = ?
	`, id64).Scan(&c.ID, &c.GroupPostID, &c.UserID, &c.Content, &c.CreatedAt, &c.AuthorFirstName, &c.AuthorLastName); err != nil {
		return nil, err
	}
	return &c, nil
}

// ListGroupPostComments returns comments for a group post
func ListGroupPostComments(postID, limit, offset int) ([]GroupPostComment, error) {
	if limit <= 0 || limit > 100 {
		limit = 20
	}
	if offset < 0 {
		offset = 0
	}

	rows, err := db.DB.Query(`
		SELECT c.id, c.group_post_id, c.user_id, c.content, c.created_at,
		       u.first_name, u.last_name
		FROM group_post_comments c
		JOIN users u ON c.user_id = u.id
		WHERE c.group_post_id = ?
		ORDER BY c.created_at ASC
		LIMIT ? OFFSET ?
	`, postID, limit, offset)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	comments := make([]GroupPostComment, 0, limit)
	for rows.Next() {
		var c GroupPostComment
		if err := rows.Scan(&c.ID, &c.GroupPostID, &c.UserID, &c.Content, &c.CreatedAt, &c.AuthorFirstName, &c.AuthorLastName); err != nil {
			return nil, err
		}
		comments = append(comments, c)
	}
	return comments, nil
}

// SetGroupPostReaction sets or updates a reaction for a group post (like)
func SetGroupPostReaction(postID, userID int, reaction string) error {
	// Ensure user is member of the group that owns this post
	var groupID int
	if err := db.DB.QueryRow(`SELECT group_id FROM group_posts WHERE id = ?`, postID).Scan(&groupID); err != nil {
		return err
	}
	member, err := isGroupMember(groupID, userID)
	if err != nil {
		return err
	}
	if !member {
		return fmt.Errorf("forbidden: cannot react in a group you're not a member of")
	}

	// Empty reaction means remove
	if reaction == "" {
		_, err := db.DB.Exec(`DELETE FROM group_post_reactions WHERE group_post_id = ? AND user_id = ?`, postID, userID)
		return err
	}

	_, err = db.DB.Exec(`
		INSERT INTO group_post_reactions (group_post_id, user_id, reaction)
		VALUES (?, ?, ?)
		ON CONFLICT(group_post_id, user_id) DO UPDATE SET reaction = excluded.reaction
	`, postID, userID, reaction)
	return err
}
