package models

import (
	"database/sql"
	"time"
)

type Follow struct {
	ID         int       `json:"id"`
	FollowerID int       `json:"follower_id"`
	FolloweeID int       `json:"followee_id"`
	Status     string    `json:"status"` // "pending", "accepted", "declined"
	CreatedAt  time.Time `json:"created_at"`
	UpdatedAt  time.Time `json:"updated_at"`
}

// ============================================================================
// FOLLOW / UNFOLLOW ACTIONS
// ============================================================================

// FollowUser creates a follow relationship (auto-accepts if public account)
func FollowUser(db *sql.DB, followerID, followeeID int) error {
	var isPublic int
	err := db.QueryRow(`SELECT is_public FROM users WHERE id = ?`, followeeID).Scan(&isPublic)
	if err != nil {
		return err
	}

	status := "pending"
	if isPublic == 1 {
		status = "accepted"
	}

	_, err = db.Exec(`
        INSERT OR IGNORE INTO follows (follower_id, followee_id, status)
        VALUES (?, ?, ?)`, followerID, followeeID, status)
	return err
}

// RespondToFollowRequest accepts or declines a follow request
func RespondToFollowRequest(db *sql.DB, followerID, followeeID int, accept bool) error {
	status := "declined"
	if accept {
		status = "accepted"
	}

	_, err := db.Exec(`
		UPDATE follows
		SET status = ?, updated_at = CURRENT_TIMESTAMP
		WHERE follower_id = ? AND followee_id = ?`, status, followerID, followeeID)
	return err
}

// UnfollowUser removes a follow relationship
func UnfollowUser(db *sql.DB, followerID, followeeID int) (int64, error) {
	res, err := db.Exec(`DELETE FROM follows WHERE follower_id = ? AND followee_id = ?`, followerID, followeeID)
	if err != nil {
		return 0, err
	}

	rows, _ := res.RowsAffected()
	return rows, nil
}

// ============================================================================
// FOLLOWER / FOLLOWING LISTS (FIXED - Returns proper User struct)
// ============================================================================

// GetFollowing returns list of users that the given user is following
func GetFollowing(db *sql.DB, userID int) ([]User, error) {
	query := `
		SELECT 
			u.id, u.email, u.password_hash, u.first_name, u.last_name, 
			u.date_of_birth, u.nickname, u.about_me, u.avatar, u.is_public, u.created_at
		FROM follows f
		JOIN users u ON f.followee_id = u.id
		WHERE f.follower_id = ? AND f.status = 'accepted'
		ORDER BY f.created_at DESC
	`

	rows, err := db.Query(query, userID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	var users []User
	for rows.Next() {
		var u User
		var nickname sql.NullString
		var aboutMe sql.NullString
		var avatarPath sql.NullString
		var isPublicInt int

		err := rows.Scan(
			&u.ID, &u.Email, &u.PasswordHash, &u.FirstName, &u.LastName,
			&u.DateOfBirth, &nickname, &aboutMe, &avatarPath,
			&isPublicInt, &u.CreatedAt,
		)
		if err != nil {
			return nil, err
		}

		// Map nullable fields
		if nickname.Valid {
			u.Nickname = &nickname.String
		}
		if aboutMe.Valid {
			u.AboutMe = &aboutMe.String
		}
		if avatarPath.Valid {
			u.AvatarPath = &avatarPath.String
		}
		u.IsPublic = isPublicInt == 1

		users = append(users, u)
	}
	return users, rows.Err()
}

// GetFollowers returns list of users following the given user
func GetFollowers(db *sql.DB, userID int) ([]User, error) {
	query := `
		SELECT 
			u.id, u.email, u.password_hash, u.first_name, u.last_name, 
			u.date_of_birth, u.nickname, u.about_me, u.avatar, u.is_public, u.created_at
		FROM follows f
		JOIN users u ON f.follower_id = u.id
		WHERE f.followee_id = ? AND f.status = 'accepted'
		ORDER BY f.created_at DESC
	`

	rows, err := db.Query(query, userID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	var users []User
	for rows.Next() {
		var u User
		var nickname sql.NullString
		var aboutMe sql.NullString
		var avatarPath sql.NullString
		var isPublicInt int

		err := rows.Scan(
			&u.ID, &u.Email, &u.PasswordHash, &u.FirstName, &u.LastName,
			&u.DateOfBirth, &nickname, &aboutMe, &avatarPath,
			&isPublicInt, &u.CreatedAt,
		)
		if err != nil {
			return nil, err
		}

		// Map nullable fields
		if nickname.Valid {
			u.Nickname = &nickname.String
		}
		if aboutMe.Valid {
			u.AboutMe = &aboutMe.String
		}
		if avatarPath.Valid {
			u.AvatarPath = &avatarPath.String
		}
		u.IsPublic = isPublicInt == 1

		users = append(users, u)
	}
	return users, rows.Err()
}

// GetPendingRequests returns list of users who sent pending follow requests to the given user
func GetPendingRequests(db *sql.DB, userID int) ([]User, error) {
	query := `
		SELECT 
			u.id, u.email, u.password_hash, u.first_name, u.last_name, 
			u.date_of_birth, u.nickname, u.about_me, u.avatar, u.is_public, u.created_at
		FROM follows f
		JOIN users u ON f.follower_id = u.id
		WHERE f.followee_id = ? AND f.status = 'pending'
		ORDER BY f.created_at DESC
	`

	rows, err := db.Query(query, userID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	var users []User
	for rows.Next() {
		var u User
		var nickname sql.NullString
		var aboutMe sql.NullString
		var avatarPath sql.NullString
		var isPublicInt int

		err := rows.Scan(
			&u.ID, &u.Email, &u.PasswordHash, &u.FirstName, &u.LastName,
			&u.DateOfBirth, &nickname, &aboutMe, &avatarPath,
			&isPublicInt, &u.CreatedAt,
		)
		if err != nil {
			return nil, err
		}

		// Map nullable fields
		if nickname.Valid {
			u.Nickname = &nickname.String
		}
		if aboutMe.Valid {
			u.AboutMe = &aboutMe.String
		}
		if avatarPath.Valid {
			u.AvatarPath = &avatarPath.String
		}
		u.IsPublic = isPublicInt == 1

		users = append(users, u)
	}
	return users, rows.Err()
}
