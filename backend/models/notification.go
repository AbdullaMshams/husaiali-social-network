package models

import (
	"database/sql"
	"encoding/json"
	"log"
	"time"
)

// Notification represents a notification in the system
type Notification struct {
	ID        int             `json:"id"`
	UserID    int             `json:"user_id"`
	ActorID   *int            `json:"actor_id,omitempty"`
	Type      string          `json:"type"`
	Payload   json.RawMessage `json:"payload,omitempty"`
	IsRead    bool            `json:"is_read"`
	CreatedAt time.Time       `json:"created_at"`
	// Enriched fields (from joins)
	ActorFirstName string `json:"actor_first_name,omitempty"`
	ActorLastName  string `json:"actor_last_name,omitempty"`
	ActorNickname  string `json:"actor_nickname,omitempty"`
	ActorAvatar    string `json:"actor_avatar,omitempty"`
}

// CreateNotification creates a new notification in the database
func CreateNotification(db *sql.DB, userID int, actorID *int, notifType string, payload interface{}) (*Notification, error) {
	var payloadJSON []byte
	var err error

	if payload != nil {
		payloadJSON, err = json.Marshal(payload)
		if err != nil {
			return nil, err
		}
	}

	query := `
		INSERT INTO notifications (user_id, actor_id, type, payload, is_read, created_at)
		VALUES (?, ?, ?, ?, 0, CURRENT_TIMESTAMP)
	`

	result, err := db.Exec(query, userID, actorID, notifType, string(payloadJSON))
	if err != nil {
		return nil, err
	}

	id, err := result.LastInsertId()
	if err != nil {
		return nil, err
	}

	return GetNotificationByID(db, int(id))
}

// GetNotificationByID retrieves a single notification by ID
func GetNotificationByID(db *sql.DB, id int) (*Notification, error) {
	query := `
		SELECT n.id, n.user_id, n.actor_id, n.type, n.payload, n.is_read, n.created_at,
			   COALESCE(u.first_name, '') as actor_first_name,
			   COALESCE(u.last_name, '') as actor_last_name,
			   COALESCE(u.nickname, '') as actor_nickname,
			   COALESCE(u.avatar, '') as actor_avatar
		FROM notifications n
		LEFT JOIN users u ON n.actor_id = u.id
		WHERE n.id = ?
	`

	var n Notification
	var actorID sql.NullInt64
	var payload sql.NullString

	err := db.QueryRow(query, id).Scan(
		&n.ID, &n.UserID, &actorID, &n.Type, &payload, &n.IsRead, &n.CreatedAt,
		&n.ActorFirstName, &n.ActorLastName, &n.ActorNickname, &n.ActorAvatar,
	)
	if err != nil {
		return nil, err
	}

	if actorID.Valid {
		actorIDInt := int(actorID.Int64)
		n.ActorID = &actorIDInt
	}

	if payload.Valid && payload.String != "" {
		n.Payload = json.RawMessage(payload.String)
	}

	return &n, nil
}

// GetUserNotifications retrieves all notifications for a user, ordered by most recent
func GetUserNotifications(db *sql.DB, userID int) ([]Notification, error) {
	query := `
		SELECT n.id, n.user_id, n.actor_id, n.type, n.payload, n.is_read, n.created_at,
			   COALESCE(u.first_name, '') as actor_first_name,
			   COALESCE(u.last_name, '') as actor_last_name,
			   COALESCE(u.nickname, '') as actor_nickname,
			   COALESCE(u.avatar, '') as actor_avatar
		FROM notifications n
		LEFT JOIN users u ON n.actor_id = u.id
		WHERE n.user_id = ?
		ORDER BY n.created_at DESC
		LIMIT 50
	`

	rows, err := db.Query(query, userID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	var notifications []Notification
	for rows.Next() {
		var n Notification
		var actorID sql.NullInt64
		var payload sql.NullString

		err := rows.Scan(
			&n.ID, &n.UserID, &actorID, &n.Type, &payload, &n.IsRead, &n.CreatedAt,
			&n.ActorFirstName, &n.ActorLastName, &n.ActorNickname, &n.ActorAvatar,
		)
		if err != nil {
			log.Printf("Error scanning notification: %v", err)
			continue
		}

		if actorID.Valid {
			actorIDInt := int(actorID.Int64)
			n.ActorID = &actorIDInt
		}

		if payload.Valid && payload.String != "" {
			n.Payload = json.RawMessage(payload.String)
		}

		notifications = append(notifications, n)
	}

	if notifications == nil {
		notifications = []Notification{}
	}

	return notifications, nil
}

// GetUnreadNotificationCount returns the count of unread notifications for a user
func GetUnreadNotificationCount(db *sql.DB, userID int) (int, error) {
	query := `SELECT COUNT(*) FROM notifications WHERE user_id = ? AND is_read = 0`

	var count int
	err := db.QueryRow(query, userID).Scan(&count)
	if err != nil {
		return 0, err
	}

	return count, nil
}

// MarkNotificationAsRead marks a specific notification as read
func MarkNotificationAsRead(db *sql.DB, notificationID, userID int) error {
	query := `UPDATE notifications SET is_read = 1 WHERE id = ? AND user_id = ?`

	_, err := db.Exec(query, notificationID, userID)
	return err
}

// MarkAllNotificationsAsRead marks all notifications for a user as read
func MarkAllNotificationsAsRead(db *sql.DB, userID int) error {
	query := `UPDATE notifications SET is_read = 1 WHERE user_id = ?`

	_, err := db.Exec(query, userID)
	return err
}

// DeleteNotification deletes a specific notification
func DeleteNotification(db *sql.DB, notificationID, userID int) error {
	query := `DELETE FROM notifications WHERE id = ? AND user_id = ?`

	result, err := db.Exec(query, notificationID, userID)
	if err != nil {
		return err
	}

	rowsAffected, err := result.RowsAffected()
	if err != nil {
		return err
	}

	if rowsAffected == 0 {
		return sql.ErrNoRows
	}

	return nil
}

// DeleteAllNotifications deletes all notifications for a user
func DeleteAllNotifications(db *sql.DB, userID int) error {
	query := `DELETE FROM notifications WHERE user_id = ?`

	_, err := db.Exec(query, userID)
	return err
}
