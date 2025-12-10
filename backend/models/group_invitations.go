package models

import (
	"database/sql"
	"encoding/json"
	"fmt"
)

// Invitation struct represents an invitation record
type Invitation struct {
	ID         int    `json:"id"`
	GroupID    int    `json:"group_id"`
	InviterID  int    `json:"inviter_id"`
	InviteeID  int    `json:"invitee_id"`
	Status     string `json:"status"`
	CreatedAt  string `json:"created_at"`
	GroupTitle string `json:"group_title"` // optional - helpful when displaying invitations
}

// CreateInvitation creates a new invitation for a user to join a group
func CreateInvitation(db *sql.DB, groupID, inviterID, inviteeID int) error {
	query := `
	INSERT INTO group_invitations (group_id, inviter_id, invitee_id, status, created_at)
	VALUES (?,?,?, 'pending', datetime('now'))
	`

	_, err := db.Exec(query, groupID, inviterID, inviteeID)
	if err != nil {
		return fmt.Errorf("failed to create invitation: %v", err)
	}

	// Also insert a persistent notification for the invitee
	inviter, uerr := GetUserByID(db, inviterID)
	if uerr == nil && inviter != nil {
		var group *Group
		if g, gerr := GetGroupByID(db, groupID); gerr == nil && g != nil {
			group = g
		}

		payload := map[string]interface{}{
			"inviter_id":   inviterID,
			"inviter_name": inviter.FirstName + " " + inviter.LastName,
			"group_id":     groupID,
		}
		if inviter.AvatarPath != nil {
			payload["inviter_avatar"] = *inviter.AvatarPath
		}
		if group != nil {
			payload["group_name"] = group.Title
		}
		payloadBytes, _ := json.Marshal(payload)
		if _, nerr := db.Exec(`INSERT INTO notifications (user_id, actor_id, type, payload) VALUES (?, ?, ?, ?)`, inviteeID, inviterID, "group_invitation", string(payloadBytes)); nerr != nil {
			// don't fail the invitation because of notification insert
			fmt.Printf("❌ failed to insert notification for group invitation: %v\n", nerr)
		}
	}
	return nil
}

// AcceptInvitation marks an invitation as accepted and adds the user to the group
func AcceptInvitation(db *sql.DB, invitationID, userId int) error {
	tx, err := db.Begin()
	if err != nil {
		return fmt.Errorf("failed to begin transaction: %v", err)
	}
	defer tx.Rollback() // rollback if anything fails

	// Step 1: Get group_id and invitee_id from the invitation
	var groupID, inviteeID int
	query := `SELECT group_id, invitee_id FROM group_invitations WHERE id = ? AND status = 'pending'`

	err = tx.QueryRow(query, invitationID).Scan(&groupID, &inviteeID)
	if err != nil {
		return fmt.Errorf("failed to find invitation: %v", err)
	}

	// Ensure the right user is accepting their own invite
	if inviteeID != userId {
		return fmt.Errorf("user is not authorized to accept this invitation")
	}

	// Step 2: Update the invitation status
	_, err = tx.Exec(`UPDATE group_invitations SET status = 'accepted' WHERE id = ?`, invitationID)
	if err != nil {
		return fmt.Errorf("failed to update invitation status: %v", err)
	}

	// Step 3: Add user as a group member
	_, err = tx.Exec(`
	INSERT INTO group_members (group_id, user_id, role, joined_at)
	VALUES (?,?, 'member', datetime('now'))
	`, groupID, userId)
	if err != nil {
		return fmt.Errorf("failed to add user to group: %v", err)
	}

	err = tx.Commit()
	if err != nil {
		return fmt.Errorf("failed to commit transaction: %v", err)
	}

	return nil
}

// DeclineInvitation marks an invitation as declined
func DeclineInvitation(db *sql.DB, invitationID, userID int) error {
	query := `UPDATE group_invitations
SET status = 'declined'
WHERE id = ? AND invitee_id = ? AND status = 'pending'
`
	result, err := db.Exec(query, invitationID, userID)
	if err != nil {
		return fmt.Errorf("failed to decline invitation: %v", err)
	}

	rowsAffected, err := result.RowsAffected()
	if err != nil {
		return fmt.Errorf("failed to get affected rows: %v", err)
	}

	if rowsAffected == 0 {
		return fmt.Errorf("no pending invitation found or user not authorized")
	}

	return nil
}

// GetUserInvitations fetches all invitations (pending, accepted, declined) for a user
func GetUserInvitations(db *sql.DB, userID int) ([]Invitation, error) {
	query := `
	SELECT gi.id, gi.group_id, gi.inviter_id, gi.invitee_id, gi.status, gi.created_at, g.title
	FROM group_invitations gi
	JOIN groups g ON gi.group_id = g.id
	WHERE gi.invitee_id = ?
	ORDER BY gi.created_at DESC
	`

	rows, err := db.Query(query, userID)
	if err != nil {
		return nil, fmt.Errorf("failed to fetch user invitations: %v", err)
	}

	defer rows.Close()

	var invitations []Invitation

	for rows.Next() {
		var inv Invitation
		err := rows.Scan(&inv.ID, &inv.GroupID, &inv.InviterID, &inv.InviteeID, &inv.Status, &inv.CreatedAt, &inv.GroupTitle)
		if err != nil {
			return nil, fmt.Errorf("failed to scan invitation row: %v", err)
		}

		invitations = append(invitations, inv)
	}
	return invitations, nil
}
