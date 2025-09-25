package db

import (
	"database/sql"
	"time"
)

// User represents a user in the social network
type User struct {
	ID        int            `json:"id"`
	Email     string         `json:"email"`
	Password  string         `json:"-"` // Never send password in JSON
	FirstName string         `json:"first_name"`
	LastName  string         `json:"last_name"`
	DOB       time.Time      `json:"dob"`
	Avatar    sql.NullString `json:"avatar"`
	Nickname  sql.NullString `json:"nickname"`
	AboutMe   sql.NullString `json:"about_me"`
	IsPublic  bool           `json:"is_public"`
	CreatedAt time.Time      `json:"created_at"`
}

// Notification represents a notification in the system
type Notification struct {
	ID        int            `json:"id"`
	UserID    int            `json:"user_id"`
	ActorID   sql.NullInt64  `json:"actor_id"`
	Type      string         `json:"type"`
	Payload   sql.NullString `json:"payload"`
	IsRead    bool           `json:"is_read"`
	CreatedAt time.Time      `json:"created_at"`
}

// PrivateMessage represents a private message between users
type PrivateMessage struct {
	ID         int       `json:"id"`
	SenderID   int       `json:"sender_id"`
	ReceiverID int       `json:"receiver_id"`
	Content    string    `json:"content"`
	IsRead     bool      `json:"is_read"`
	CreatedAt  time.Time `json:"created_at"`
}

// Group represents a group in the social network
type Group struct {
	ID          int            `json:"id"`
	OwnerID     int            `json:"owner_id"`
	Title       string         `json:"title"`
	Description sql.NullString `json:"description"`
	CreatedAt   time.Time      `json:"created_at"`
}

// GroupMember represents group membership
type GroupMember struct {
	ID       int       `json:"id"`
	GroupID  int       `json:"group_id"`
	UserID   int       `json:"user_id"`
	JoinedAt time.Time `json:"joined_at"`
}