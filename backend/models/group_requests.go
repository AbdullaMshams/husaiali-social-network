package models

import (
	"database/sql"
	"encoding/json"
	"fmt"
	"log"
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
	query := `
INSERT INTO group_requests (group_id, user_id, status, created_at)
		VALUES (?, ?, 'pending', datetime('now'))
`
	_, err := db.Exec(query, groupID, userID)
	if err != nil {

		return fmt.Errorf("failed to create join request: %v", err)
	}

	// After creating the join request, insert a notification for the group owner
	// so they can see and respond to the request later.
	var ownerID int
	var groupTitle string
	err = db.QueryRow(`SELECT owner_id, title FROM groups WHERE id = ?`, groupID).Scan(&ownerID, &groupTitle)
	if err != nil {
		// not critical for join request creation; just log and return success
		log.Printf("⚠️ could not fetch group info for notification: %v", err)
		return nil
	}

	// Fetch requester info for payload
	requester, rerr := GetUserByID(db, userID)
	if rerr != nil {
		log.Printf("⚠️ could not fetch requester info for notification: %v", rerr)
		return nil
	}

	payload := map[string]interface{}{
		"requester_id":   userID,
		"requester_name": requester.FirstName + " " + requester.LastName,
		"group_id":       groupID,
		"group_name":     groupTitle,
	}
	if requester.AvatarPath.Valid {
		payload["requester_avatar"] = requester.AvatarPath.String
	}
	payloadBytes, _ := json.Marshal(payload)

	if _, nerr := db.Exec(`INSERT INTO notifications (user_id, actor_id, type, payload) VALUES (?, ?, ?, ?)`, ownerID, userID, "group_join_request", string(payloadBytes)); nerr != nil {
		log.Printf("❌ failed to insert notification for group join request: %v", nerr)
		// don't fail the join request because of notification insert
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
