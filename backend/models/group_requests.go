package models

import (
	"database/sql"
	"encoding/json"
	"fmt"
)

// Request struct represents a user's join request to a group
type Request struct {
	ID         int    `json:"id"`
	GroupID    int    `json:"group_id"`
	UserID     int    `json:"user_id"`
	Status     string `json:"status"`
	CreatedAt  string `json:"created_at"`
	GroupTitle string `json:"group_title"` // for displaying the group name easily
}

// CreateJoinRequest creates a new join request from a user to a group
func CreateJoinRequest(db *sql.DB, groupID, userID int) error {
	// Check if there's already a pending request
	var existingRequestID int
	checkQuery := `SELECT id FROM group_requests WHERE group_id = ? AND user_id = ? AND status = 'pending'`
	err := db.QueryRow(checkQuery, groupID, userID).Scan(&existingRequestID)
	if err == nil {
		// Found an existing pending request
		return fmt.Errorf("you already have a pending join request for this group")
	} else if err != sql.ErrNoRows {
		// Database error
		return fmt.Errorf("failed to check existing requests: %v", err)
	}

	// Delete any old join requests (accepted, declined, etc.) for this user/group combination
	// This handles cases where the user was previously in the group and left or was kicked
	deleteOldQuery := `DELETE FROM group_requests WHERE group_id = ? AND user_id = ? AND status != 'pending'`
	_, err = db.Exec(deleteOldQuery, groupID, userID)
	if err != nil {
		return fmt.Errorf("failed to clean up old requests: %v", err)
	}

	// No pending request found, create a new one
	query := `
INSERT INTO group_requests (group_id, user_id, status, created_at)
		VALUES (?, ?, 'pending', datetime('now'))
`
	_, err = db.Exec(query, groupID, userID)
	if err != nil {
		return fmt.Errorf("failed to create join request: %v", err)
	}

	// Also insert a persistent notification for the group owner
	// Fetch requester info and group info
	requester, uerr := GetUserByID(db, userID)
	var requesterName string
	var requesterAvatar *string
	if uerr == nil && requester != nil {
		requesterName = requester.FirstName + " " + requester.LastName
		requesterAvatar = requester.AvatarPath
	}
	group, gerr := GetGroupByID(db, groupID)
	var groupTitle string
	var ownerID int
	if gerr == nil && group != nil {
		groupTitle = group.Title
		ownerID = group.OwnerID
	}

	payload := map[string]interface{}{
		"requester_id":   userID,
		"requester_name": requesterName,
		"group_id":       groupID,
	}
	if requesterAvatar != nil {
		payload["requester_avatar"] = *requesterAvatar
	}
	if groupTitle != "" {
		payload["group_name"] = groupTitle
	}
	if ownerID != 0 {
		payloadBytes, _ := json.Marshal(payload)
		if _, nerr := db.Exec(`INSERT INTO notifications (user_id, actor_id, type, payload) VALUES (?, ?, ?, ?)`, ownerID, userID, "join_request", string(payloadBytes)); nerr != nil {
			// don't fail the join request because of notification insert
			fmt.Printf("❌ failed to insert notification for join request: %v\n", nerr)
		}
	}

	return nil
}

// AcceptJoinRequest allows a group owner to accept a user's join request
func AcceptJoinRequest(db *sql.DB, requestID, ownerID int) error {
	tx, err := db.Begin()
	if err != nil {
		return fmt.Errorf("failed to begin transaction: %v", err)
	}
	defer tx.Rollback()

	// Step 1: Get request info and verify ownership
	var groupID, userID, groupOwnerID int
	query := `
		SELECT gr.group_id, gr.user_id, g.owner_id
		FROM group_requests gr
		JOIN groups g ON gr.group_id = g.id
		WHERE gr.id = ? AND gr.status = 'pending'
	`
	err = tx.QueryRow(query, requestID).Scan(&groupID, &userID, &groupOwnerID)
	if err != nil {
		return fmt.Errorf("failed to find pending request: %v", err)
	}

	// Step 2: Ensure only group owner can accept
	if groupOwnerID != ownerID {
		return fmt.Errorf("only the group owner can accept join requests")
	}

	// Step 3: Update request status
	_, err = tx.Exec(`UPDATE group_requests SET status = 'accepted' WHERE id = ?`, requestID)
	if err != nil {
		return fmt.Errorf("failed to update request status: %v", err)
	}

	// Step 4: Add user as group member
	_, err = tx.Exec(`
		INSERT INTO group_members (group_id, user_id, role, joined_at)
		VALUES (?, ?, 'member', datetime('now'))
	`, groupID, userID)
	if err != nil {
		return fmt.Errorf("failed to add user to group: %v", err)
	}

	// Step 5: Commit transaction
	err = tx.Commit()
	if err != nil {
		return fmt.Errorf("failed to commit transaction: %v", err)
	}

	return nil
}

// DeclineJoinRequest allows a group owner to decline a user's join request
func DeclineJoinRequest(db *sql.DB, requestID, ownerID int) error {
	// Step 1: Verify ownership and request status
	var groupOwnerID int
	query := `
		SELECT g.owner_id
		FROM group_requests gr
		JOIN groups g ON gr.group_id = g.id
		WHERE gr.id = ? AND gr.status = 'pending'
	`
	err := db.QueryRow(query, requestID).Scan(&groupOwnerID)
	if err != nil {
		return fmt.Errorf("failed to find pending request: %v", err)
	}

	// Step 2: Check if current user is the owner
	if groupOwnerID != ownerID {
		return fmt.Errorf("only the group owner can decline join requests")
	}

	// Step 3: Update request status
	_, err = db.Exec(`UPDATE group_requests SET status = 'declined' WHERE id = ?`, requestID)
	if err != nil {
		return fmt.Errorf("failed to update request status: %v", err)
	}

	return nil
}

// GetGroupRequests returns all join requests for a given group
func GetGroupRequests(db *sql.DB, groupID int) ([]Request, error) {
	query := `
		SELECT id, group_id, user_id, status, created_at
		FROM group_requests
		WHERE group_id = ?
		ORDER BY created_at DESC
	`

	rows, err := db.Query(query, groupID)
	if err != nil {
		return nil, fmt.Errorf("failed to fetch group requests: %v", err)
	}
	defer rows.Close()

	var requests []Request

	for rows.Next() {
		var r Request
		err := rows.Scan(&r.ID, &r.GroupID, &r.UserID, &r.Status, &r.CreatedAt)
		if err != nil {
			return nil, fmt.Errorf("failed to scan group request: %v", err)
		}
		requests = append(requests, r)
	}

	return requests, nil
}
