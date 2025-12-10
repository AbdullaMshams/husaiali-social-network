package models

import (
	"database/sql"
	"fmt"
)

// AddGroupMember inserts a new member into a group with a given role ("admin" or "member")
func AddGroupMember(db *sql.DB, groupID, userID int, role string) error {
	query := `
		INSERT INTO group_members (group_id, user_id, role)
		VALUES (?, ?, ?)
	`
	_, err := db.Exec(query, groupID, userID, role)
	if err != nil {
		return fmt.Errorf("failed to add group member: %v", err)
	}
	return nil
}

// RemoveGroupMember deletes a member from a group
func RemoveGroupMember(db *sql.DB, groupID, userID int) error {
	query := `
		DELETE FROM group_members
		WHERE group_id = ? AND user_id = ?
	`
	_, err := db.Exec(query, groupID, userID)
	if err != nil {
		return fmt.Errorf("failed to remove group member: %v", err)
	}

	// Also delete any existing join requests for this user/group combination
	// This allows the user to rejoin the group later if they want
	deleteRequestsQuery := `
		DELETE FROM group_requests
		WHERE group_id = ? AND user_id = ?
	`
	_, err = db.Exec(deleteRequestsQuery, groupID, userID)
	if err != nil {
		// Log but don't fail the operation if request cleanup fails
		fmt.Printf("Warning: failed to delete join requests: %v\n", err)
	}

	return nil
}

// GetGroupMembers returns all users that belong to a specific group
func GetGroupMembers(db *sql.DB, groupID int) ([]User, error) {
	query := `SELECT u.id, u.first_name, u.last_name, u.email, u.nickname
FROM users u
INNER JOIN group_members gm ON u.id = gm.user_id
WHERE gm.group_id = ?
`

	rows, err := db.Query(query, groupID)
	if err != nil {
		return nil, fmt.Errorf("failed to get group members: %v", err)
	}
	defer rows.Close()

	var members []User

	for rows.Next() {
		var u User
		var nickname sql.NullString
		if err := rows.Scan(&u.ID, &u.FirstName, &u.LastName, &u.Email, &nickname); err != nil {
			return nil, err
		}
		// Map nullable nickname field
		if nickname.Valid {
			u.Nickname = &nickname.String
		}
		members = append(members, u)
	}
	if err = rows.Err(); err != nil {
		return nil, err
	}
	return members, nil
}

// IsGroupMember checks if a user is already a member of a given group
func IsGroupMember(db *sql.DB, groupID, userID int) (bool, error) {
	query := `
		SELECT COUNT(*)
		FROM group_members
		WHERE group_id = ? AND user_id = ?
	`

	var count int
	err := db.QueryRow(query, groupID, userID).Scan(&count)
	if err != nil {
		return false, fmt.Errorf("failed to check membership: %v", err)
	}

	return count > 0, nil
}
