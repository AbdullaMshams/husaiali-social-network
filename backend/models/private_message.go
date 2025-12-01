package models

import (
	"database/sql"
	"fmt"
	"time"
)

// PrivateMessage represents a single private message
type PrivateMessage struct {
	ID         int       `json:"id"`
	SenderID   int       `json:"sender_id"`
	ReceiverID int       `json:"receiver_id"`
	Content    string    `json:"content"`
	IsRead     bool      `json:"is_read"`
	CreatedAt  time.Time `json:"created_at"`
}

// PrivateChatWithLastMessage represents a private chat with the other user's info and last message
type PrivateChatWithLastMessage struct {
	UserID          int            `json:"user_id"`
	FirstName       string         `json:"first_name"`
	LastName        string         `json:"last_name"`
	Nickname        sql.NullString `json:"-"`
	AvatarPath      sql.NullString `json:"-"`
	LastMessage     sql.NullString `json:"-"`
	LastMessageTime sql.NullString `json:"-"`
	LastSenderID    sql.NullInt64  `json:"-"`
	UnreadCount     int            `json:"unread_count"`
}

// MarshalJSON for PrivateChatWithLastMessage
func (p PrivateChatWithLastMessage) MarshalJSON() ([]byte, error) {
	type Alias PrivateChatWithLastMessage

	nickname := ""
	if p.Nickname.Valid {
		nickname = p.Nickname.String
	}

	avatarPath := ""
	if p.AvatarPath.Valid {
		avatarPath = p.AvatarPath.String
	}

	lastMessage := ""
	if p.LastMessage.Valid {
		lastMessage = p.LastMessage.String
	}

	lastMessageTime := ""
	if p.LastMessageTime.Valid {
		lastMessageTime = p.LastMessageTime.String
	}

	lastSenderID := int64(0)
	if p.LastSenderID.Valid {
		lastSenderID = p.LastSenderID.Int64
	}

	return []byte(fmt.Sprintf(`{
		"user_id": %d,
		"first_name": "%s",
		"last_name": "%s",
		"nickname": "%s",
		"avatar_path": "%s",
		"last_message": "%s",
		"last_message_time": "%s",
		"last_sender_id": %d,
		"unread_count": %d
	}`, p.UserID, p.FirstName, p.LastName, nickname, avatarPath,
		lastMessage, lastMessageTime, lastSenderID, p.UnreadCount)), nil
}

// GetMutualFollowers returns users where both users follow each other with accepted status
func GetMutualFollowers(db *sql.DB, userID int) ([]User, error) {
	query := `
		SELECT DISTINCT
			u.id, u.email, u.first_name, u.last_name, u.date_of_birth,
			u.nickname, u.about_me, u.avatar, u.is_public, u.created_at
		FROM users u
		INNER JOIN follows f1 ON u.id = f1.followee_id
		INNER JOIN follows f2 ON u.id = f2.follower_id
		WHERE f1.follower_id = ?
		AND f1.status = 'accepted'
		AND f2.followee_id = ?
		AND f2.status = 'accepted'
		ORDER BY u.first_name, u.last_name
	`

	rows, err := db.Query(query, userID, userID)
	if err != nil {
		return nil, fmt.Errorf("failed to get mutual followers: %v", err)
	}
	defer rows.Close()

	var users []User
	for rows.Next() {
		var user User
		var nickname sql.NullString
		var aboutMe sql.NullString
		var avatarPath sql.NullString
		var isPublicInt int

		err := rows.Scan(
			&user.ID, &user.Email, &user.FirstName, &user.LastName,
			&user.DateOfBirth, &nickname, &aboutMe, &avatarPath,
			&isPublicInt, &user.CreatedAt,
		)
		if err != nil {
			return nil, fmt.Errorf("failed to scan user: %v", err)
		}

		// Map nullable fields
		if nickname.Valid {
			user.Nickname = &nickname.String
		}
		if aboutMe.Valid {
			user.AboutMe = &aboutMe.String
		}
		if avatarPath.Valid {
			user.AvatarPath = &avatarPath.String
		}
		user.IsPublic = isPublicInt == 1

		users = append(users, user)
	}

	if err = rows.Err(); err != nil {
		return nil, err
	}

	return users, nil
}

// GetPrivateChatsWithLastMessage returns all private chats for a user with last message info
func GetPrivateChatsWithLastMessage(db *sql.DB, userID int) ([]PrivateChatWithLastMessage, error) {
	query := `
		SELECT
			u.id,
			u.first_name,
			u.last_name,
			u.nickname,
			u.avatar,
			pm.content AS last_message,
			pm.created_at AS last_message_time,
			pm.sender_id AS last_sender_id,
			COALESCE((
				SELECT COUNT(*)
				FROM private_messages
				WHERE receiver_id = ? AND sender_id = u.id AND is_read = 0
			), 0) AS unread_count
		FROM users u
		INNER JOIN follows f1 ON u.id = f1.followee_id
		INNER JOIN follows f2 ON u.id = f2.follower_id
		LEFT JOIN private_messages pm ON (
			(pm.sender_id = ? AND pm.receiver_id = u.id) OR
			(pm.sender_id = u.id AND pm.receiver_id = ?)
		)
		AND pm.id = (
			SELECT MAX(id)
			FROM private_messages
			WHERE (sender_id = ? AND receiver_id = u.id) OR
				  (sender_id = u.id AND receiver_id = ?)
		)
		WHERE f1.follower_id = ?
		AND f1.status = 'accepted'
		AND f2.followee_id = ?
		AND f2.status = 'accepted'
		ORDER BY pm.created_at DESC, u.first_name, u.last_name
	`

	rows, err := db.Query(query, userID, userID, userID, userID, userID, userID, userID)
	if err != nil {
		return nil, fmt.Errorf("failed to get private chats with messages: %v", err)
	}
	defer rows.Close()

	var chats []PrivateChatWithLastMessage
	for rows.Next() {
		var chat PrivateChatWithLastMessage
		err := rows.Scan(
			&chat.UserID,
			&chat.FirstName,
			&chat.LastName,
			&chat.Nickname,
			&chat.AvatarPath,
			&chat.LastMessage,
			&chat.LastMessageTime,
			&chat.LastSenderID,
			&chat.UnreadCount,
		)
		if err != nil {
			return nil, fmt.Errorf("failed to scan private chat: %v", err)
		}
		chats = append(chats, chat)
	}

	if err = rows.Err(); err != nil {
		return nil, err
	}

	return chats, nil
}

// GetPrivateMessages returns message history between two users
func GetPrivateMessages(db *sql.DB, userID1, userID2 int, limit int) ([]PrivateMessage, error) {
	query := `
		SELECT id, sender_id, receiver_id, content, is_read, created_at
		FROM private_messages
		WHERE (sender_id = ? AND receiver_id = ?) OR (sender_id = ? AND receiver_id = ?)
		ORDER BY created_at DESC
		LIMIT ?
	`

	rows, err := db.Query(query, userID1, userID2, userID2, userID1, limit)
	if err != nil {
		return nil, fmt.Errorf("failed to get private messages: %v", err)
	}
	defer rows.Close()

	var messages []PrivateMessage
	for rows.Next() {
		var msg PrivateMessage
		var isReadInt int

		err := rows.Scan(
			&msg.ID,
			&msg.SenderID,
			&msg.ReceiverID,
			&msg.Content,
			&isReadInt,
			&msg.CreatedAt,
		)
		if err != nil {
			return nil, fmt.Errorf("failed to scan private message: %v", err)
		}

		msg.IsRead = isReadInt == 1
		messages = append(messages, msg)
	}

	if err = rows.Err(); err != nil {
		return nil, err
	}

	// Reverse to get chronological order (oldest first)
	for i, j := 0, len(messages)-1; i < j; i, j = i+1, j-1 {
		messages[i], messages[j] = messages[j], messages[i]
	}

	return messages, nil
}

// CreatePrivateMessage creates a new private message
func CreatePrivateMessage(db *sql.DB, senderID, receiverID int, content string) (*PrivateMessage, error) {
	result, err := db.Exec(`
		INSERT INTO private_messages (sender_id, receiver_id, content, is_read, created_at)
		VALUES (?, ?, ?, 0, ?)
	`, senderID, receiverID, content, time.Now())

	if err != nil {
		return nil, fmt.Errorf("failed to create private message: %v", err)
	}

	id, err := result.LastInsertId()
	if err != nil {
		return nil, fmt.Errorf("failed to get last insert id: %v", err)
	}

	return &PrivateMessage{
		ID:         int(id),
		SenderID:   senderID,
		ReceiverID: receiverID,
		Content:    content,
		IsRead:     false,
		CreatedAt:  time.Now(),
	}, nil
}

// MarkPrivateMessagesAsRead marks all messages from a sender to receiver as read
func MarkPrivateMessagesAsRead(db *sql.DB, receiverID, senderID int) error {
	_, err := db.Exec(`
		UPDATE private_messages
		SET is_read = 1
		WHERE receiver_id = ? AND sender_id = ? AND is_read = 0
	`, receiverID, senderID)

	if err != nil {
		return fmt.Errorf("failed to mark messages as read: %v", err)
	}

	return nil
}

// CheckMutualFollow checks if two users follow each other with accepted status
func CheckMutualFollow(db *sql.DB, userID1, userID2 int) (bool, error) {
	var count int
	query := `
		SELECT COUNT(*)
		FROM follows f1
		INNER JOIN follows f2
		WHERE f1.follower_id = ? AND f1.followee_id = ? AND f1.status = 'accepted'
		AND f2.follower_id = ? AND f2.followee_id = ? AND f2.status = 'accepted'
	`

	err := db.QueryRow(query, userID1, userID2, userID2, userID1).Scan(&count)
	if err != nil {
		return false, fmt.Errorf("failed to check mutual follow: %v", err)
	}

	return count > 0, nil
}
