package models

import (
	"database/sql"
	"encoding/json"
	"fmt"
)

// GroupWithLastMessage represents a group with its last message info
type GroupWithLastMessage struct {
    ID              int            `json:"id"`
    Title           string         `json:"title"`
    CoverImage      sql.NullString `json:"-"`
    LogoImage       sql.NullString `json:"-"`
    LastMessage     sql.NullString `json:"last_message"`
    LastMessageTime sql.NullString `json:"last_message_time"`
    LastSenderID    sql.NullInt64  `json:"last_sender_id"`
    MemberCount     int            `json:"member_count"`
    CreatedAt       string         `json:"created_at"`
    OwnerID         int            `json:"owner_id"`
}

// MarshalJSON for GroupWithLastMessage
func (g GroupWithLastMessage) MarshalJSON() ([]byte, error) {
	type Alias GroupWithLastMessage
	return json.Marshal(&struct {
		*Alias
		CoverImage      string `json:"cover_image"`
		LogoImage       string `json:"logo_image"`
		LastMessage     string `json:"last_message"`
		LastMessageTime string `json:"last_message_time"`
		LastSenderID    int64  `json:"last_sender_id"`
	}{
		Alias:           (*Alias)(&g),
		CoverImage:      g.CoverImage.String,
		LogoImage:       g.LogoImage.String,
		LastMessage:     g.LastMessage.String,
		LastMessageTime: g.LastMessageTime.String,
		LastSenderID:    g.LastSenderID.Int64,
	})
}

// GetUserGroupsWithLastMessage returns groups user is member of with last message
func GetUserGroupsWithLastMessage(db *sql.DB, userID int) ([]GroupWithLastMessage, error) {
   query := `
        SELECT
            g.id,
            g.title,
            g.cover_image,
            g.logo_image,
            gm2.content AS last_message,
            gm2.created_at AS last_message_time,
            gm2.sender_id AS last_sender_id,
            (SELECT COUNT(*) FROM group_members WHERE group_id = g.id) AS member_count,
            g.created_at,
            g.owner_id
        FROM groups g
		INNER JOIN group_members gm ON g.id = gm.group_id
		LEFT JOIN group_messages gm2 ON g.id = gm2.group_id
		AND gm2.id = (SELECT MAX(id) FROM group_messages WHERE group_id = g.id)
		WHERE gm.user_id = ?
		ORDER BY gm2.created_at DESC, g.id DESC`

		rows, err := db.Query(query, userID)
		if err != nil {
			return nil, fmt.Errorf("failed to get user groups with messages: %v", err)
		}
		defer rows.Close()

		var groups []GroupWithLastMessage
		for rows.Next(){
			var g GroupWithLastMessage
			err := rows.Scan(
				&g.ID,
				&g.Title,
				&g.CoverImage,
				&g.LogoImage,
				&g.LastMessage,
				&g.LastMessageTime,
				&g.LastSenderID,
				&g.MemberCount,
				&g.CreatedAt,
				&g.OwnerID,
			)
			if err !=nil{
				return nil, fmt.Errorf("failed to scan group: %v", err)
			}
			groups = append(groups, g)
		}

		if err = rows.Err(); err !=nil{
			return nil, err
		}
		return groups, nil

}