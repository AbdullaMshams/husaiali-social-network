package models

import (
	"database/sql"
	"encoding/json"
	"fmt"
)

// Group represents a group in the social network
type Group struct {
	ID          int            `json:"id"`
	OwnerID     int            `json:"owner_id"`
	Title       string         `json:"title"`
	Description string         `json:"description"`
	CreatedAt   string         `json:"created_at"`
	MemberCount int            `json:"member_count"`
	CoverImage  sql.NullString `json:"-"`
	LogoImage   sql.NullString `json:"-"`
}

// MarshalJSON customizes JSON serialization for Group
func (g Group) MarshalJSON() ([]byte, error) {
	type Alias Group
	return json.Marshal(&struct {
		*Alias
		CoverImage string `json:"cover_image"`
		LogoImage  string `json:"logo_image"`
	}{
		Alias:      (*Alias)(&g),
		CoverImage: g.CoverImage.String,
		LogoImage:  g.LogoImage.String,
	})
}

// CreateGroup inserts a new group into the database
func CreateGroup(db *sql.DB, ownerID int, title, description, coverImage, logoImage string) (int64, error) {
	//logo_image is not in the db to insert it
	query := `
		INSERT INTO groups (owner_id, title, description, cover_image, created_at)
VALUES (?, ?, ?, ?, datetime('now'))
	`
	result, err := db.Exec(query, ownerID, title, description, coverImage, logoImage)
	if err != nil {
		return 0, err
	}

	groupID, err := result.LastInsertId()
	if err != nil {
		return 0, err
	}
	// Automatically add creator as a member
	err = AddGroupMember(db, int(groupID), ownerID, "owner")
	if err != nil {
		return 0, err
	}

	return groupID, nil
}

// GetAllGroups returns a list of all groups with member counts
func GetAllGroups(db *sql.DB) ([]Group, error) {
	//g.logo_image,
	query := `
    SELECT g.id, g.owner_id, g.title, g.description, g.created_at, g.cover_image, COUNT(gm.user_id) as member_count
    FROM groups g
    LEFT JOIN group_members gm ON g.id = gm.group_id
    GROUP BY g.id
`

	rows, err := db.Query(query)
	if err != nil {
		return nil, err
	}

	defer rows.Close()

	var groups []Group

	for rows.Next() {
		var g Group
		// &g.LogoImage,
		err := rows.Scan(&g.ID, &g.OwnerID, &g.Title, &g.Description, &g.CreatedAt, &g.CoverImage, &g.MemberCount)
		if err != nil {
			return nil, err
		}
		groups = append(groups, g)
	}
	return groups, nil
}

// GetGroupByID returns a single group by its ID
func GetGroupByID(db *sql.DB, groupID int) (*Group, error) {
	query := `SELECT id, owner_id, title, description, created_at
	FROM groups
	WHERE id = ?
	`

	row := db.QueryRow(query, groupID)
	var g Group

	err := row.Scan(&g.ID, &g.OwnerID, &g.Title, &g.Description, &g.CreatedAt)

	if err != nil {
		if err == sql.ErrNoRows {
			return nil, nil // no group found
		}
		return nil, err
	}

	return &g, nil
}

// GetUserGroups returns all groups that a specific user is a member of
func GetUserGroups(db *sql.DB, userID int) ([]Group, error) {
	query := `
		SELECT g.id, g.owner_id, g.title, g.description, g.created_at
		FROM groups g
		INNER JOIN group_members gm ON g.id = gm.group_id
		WHERE gm.user_id = ?
		ORDER BY g.created_at DESC
	`

	rows, err := db.Query(query, userID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	var groups []Group

	for rows.Next() {
		var g Group
		err := rows.Scan(&g.ID, &g.OwnerID, &g.Title, &g.Description, &g.CreatedAt)
		if err != nil {
			return nil, err
		}
		groups = append(groups, g)
	}

	return groups, nil
}

// DeleteGroup deletes a group if the user is the owner
func DeleteGroup(db *sql.DB, groupID, ownerID int) error {
	// First we check if the group exists and belongs to the owner
	var dbOwnerID int
	err := db.QueryRow("SELECT owner_id FROM groups WHERE id = ?", groupID).Scan(&dbOwnerID)
	if err != nil {
		if err == sql.ErrNoRows {
			return fmt.Errorf("group not found")
		}
		return err
	}

	//we check if the owner id is matches correctly
	if dbOwnerID != ownerID {
		return fmt.Errorf("only the group owner can delete this group")
	}

	// If the owner matches, delete the group
	_, err = db.Exec("DELETE FROM groups WHERE id = ?", groupID)
	if err != nil {
		return err
	}

	// Optionally(for now): we also remove all group members
	_, _ = db.Exec("DELETE FROM group_members WHERE group_id = ?", groupID)

	return nil
}
