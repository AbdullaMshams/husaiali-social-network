package models

import (
	"database/sql"
	"time"
)

type Message struct {
	MessageID int    `json:"message_id"`
	From      int    `json:"from"`
	To        int    `json:"to"`
	Content   string `json:"content"`
	Timestamp string `json:"timestamp"`
	Seen      bool   `json:"seen"`
}

// SaveMessage saves a private message between two users
func SaveMessage(database *sql.DB, senderID int, receiverID int, content string) error {
	query := `
		INSERT INTO private_messages (sender_id, receiver_id, content, is_read)
		VALUES (?, ?, ?, 0)
	`
	_, err := database.Exec(query, senderID, receiverID, content)
	return err
}

// SaveGroupMessage saves a message to a group chat and returns messageID and timestamp
func SaveGroupMessage(database *sql.DB, groupID int, senderID int, content string) (int64, string, error) {
	query := `
		INSERT INTO group_messages (group_id, sender_id, content)
		VALUES (?, ?, ?)
	`
	result, err := database.Exec(query, groupID, senderID, content)
	if err != nil {
		return 0, "", err
	}

	messageID, err := result.LastInsertId()
	if err != nil {
		return 0, "", err
	}

	timestamp := time.Now().Format("2006-01-02 15:04:05")
	return messageID, timestamp, nil
}

// GetGroupChatHistory fetches recent messages from a group chat
func GetGroupChatHistory(database *sql.DB, groupID int, limit int) ([]Message, error) {
	query := `
		SELECT id, sender_id, group_id as receiver_id, content, created_at
		FROM group_messages
		WHERE group_id = ?
		ORDER BY created_at DESC
		LIMIT ?
	`

	rows, err := database.Query(query, groupID, limit)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	var messages []Message

	for rows.Next() {
		var msg Message
		err := rows.Scan(&msg.MessageID, &msg.From, &msg.To, &msg.Content, &msg.Timestamp)
		if err != nil {
			return nil, err
		}
		messages = append(messages, msg)
	}

	// Reverse to show oldest first (chronological order)
	for i, j := 0, len(messages)-1; i < j; i, j = i+1, j-1 {
		messages[i], messages[j] = messages[j], messages[i]
	}

	return messages, nil
}

// Group represents a chat group
type Group struct {
	ID          int    `json:"id"`
	Title       string `json:"title"`
	Description string `json:"description"`
}

// GetAllGroups fetches all available groups for the user to choose from
func GetAllGroups(database *sql.DB) ([]Group, error) {
	query := `SELECT id, title, description FROM groups ORDER BY id`

	rows, err := database.Query(query)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	var groups []Group
	for rows.Next() {
		var group Group
		err := rows.Scan(&group.ID, &group.Title, &group.Description)
		if err != nil {
			return nil, err
		}
		groups = append(groups, group)
	}

	return groups, nil
}

// GetPrivateChatHistory fetches recent messages from a private chat
func GetPrivateChatHistory(database *sql.DB, userID1, userID2 int, limit int) ([]Message, error) {
	query := `
		SELECT id, sender_id, receiver_id, content, created_at
		FROM private_messages
		WHERE (sender_id = ? AND receiver_id = ?) OR (sender_id = ? AND receiver_id = ?)
		ORDER BY created_at DESC
		LIMIT ?
	`

	rows, err := database.Query(query, userID1, userID2, userID2, userID1, limit)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	var messages []Message

	for rows.Next() {
		var msg Message
		err := rows.Scan(&msg.MessageID, &msg.From, &msg.To, &msg.Content, &msg.Timestamp)
		if err != nil {
			return nil, err
		}
		messages = append(messages, msg)
	}

	// Reverse to show oldest first (chronological order)
	for i, j := 0, len(messages)-1; i < j; i, j = i+1, j-1 {
		messages[i], messages[j] = messages[j], messages[i]
	}

	return messages, nil
}