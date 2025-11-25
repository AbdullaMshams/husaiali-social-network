package models

import (
	"database/sql"
	"fmt"
	"time"
)

type Event struct {
	ID          int       `json:"id"`
	GroupID     int       `json:"group_id"`
	CreatorID   int       `json:"creator_id"`
	Title       string    `json:"title"`
	Description string    `json:"description"`
	EventTime   string    `json:"event_time"`
	CreatedAt   time.Time `json:"created_at"`
}

type EventResponse struct {
	ID        int       `json:"id"`
	EventID   int       `json:"event_id"`
	UserID    int       `json:"user_id"`
	Response  string    `json:"response"` // going, not_going, maybe
	CreatedAt time.Time `json:"created_at"`
}

type EventWithResponses struct {
	Event
	GoingCount    int `json:"going_count"`
	NotGoingCount int `json:"not_going_count"`
	MaybeCount    int `json:"maybe_count"`
	UserResponse  string `json:"user_response"` // Current user's response
}

// CreateEvent creates a new event in a group
func CreateEvent(db *sql.DB, groupID, creatorID int, title, description, eventTime string) (int64, error) {
	query := `
		INSERT INTO events (group_id, creator_id, title, description, event_time)
		VALUES (?, ?, ?, ?, ?)
	`

	result, err := db.Exec(query, groupID, creatorID, title, description, eventTime)
	if err != nil {
		return 0, fmt.Errorf("failed to create event: %v", err)
	}

	eventID, err := result.LastInsertId()
	if err != nil {
		return 0, fmt.Errorf("failed to get event ID: %v", err)
	}

	return eventID, nil
}

// GetEventsByGroupID returns all events for a specific group with response counts
func GetEventsByGroupID(db *sql.DB, groupID, userID int) ([]EventWithResponses, error) {
	query := `
		SELECT
			e.id, e.group_id, e.creator_id, e.title, e.description, e.event_time, e.created_at,
			SUM(CASE WHEN er.response = 'going' THEN 1 ELSE 0 END) as going_count,
			SUM(CASE WHEN er.response = 'not_going' THEN 1 ELSE 0 END) as not_going_count,
			SUM(CASE WHEN er.response = 'maybe' THEN 1 ELSE 0 END) as maybe_count,
			(SELECT response FROM event_responses WHERE event_id = e.id AND user_id = ? LIMIT 1) as user_response
		FROM events e
		LEFT JOIN event_responses er ON e.id = er.event_id
		WHERE e.group_id = ?
		GROUP BY e.id
		ORDER BY e.event_time ASC
	`

	rows, err := db.Query(query, userID, groupID)
	if err != nil {
		return nil, fmt.Errorf("failed to query events: %v", err)
	}
	defer rows.Close()

	var events []EventWithResponses
	for rows.Next() {
		var event EventWithResponses
		var userResponse sql.NullString

		err := rows.Scan(
			&event.ID,
			&event.GroupID,
			&event.CreatorID,
			&event.Title,
			&event.Description,
			&event.EventTime,
			&event.CreatedAt,
			&event.GoingCount,
			&event.NotGoingCount,
			&event.MaybeCount,
			&userResponse,
		)
		if err != nil {
			return nil, fmt.Errorf("failed to scan event: %v", err)
		}

		if userResponse.Valid {
			event.UserResponse = userResponse.String
		}

		events = append(events, event)
	}

	return events, nil
}

// GetEventByID returns a specific event with response counts
func GetEventByID(db *sql.DB, eventID, userID int) (*EventWithResponses, error) {
	query := `
		SELECT
			e.id, e.group_id, e.creator_id, e.title, e.description, e.event_time, e.created_at,
			SUM(CASE WHEN er.response = 'going' THEN 1 ELSE 0 END) as going_count,
			SUM(CASE WHEN er.response = 'not_going' THEN 1 ELSE 0 END) as not_going_count,
			SUM(CASE WHEN er.response = 'maybe' THEN 1 ELSE 0 END) as maybe_count,
			(SELECT response FROM event_responses WHERE event_id = e.id AND user_id = ? LIMIT 1) as user_response
		FROM events e
		LEFT JOIN event_responses er ON e.id = er.event_id
		WHERE e.id = ?
		GROUP BY e.id
	`

	var event EventWithResponses
	var userResponse sql.NullString

	err := db.QueryRow(query, userID, eventID).Scan(
		&event.ID,
		&event.GroupID,
		&event.CreatorID,
		&event.Title,
		&event.Description,
		&event.EventTime,
		&event.CreatedAt,
		&event.GoingCount,
		&event.NotGoingCount,
		&event.MaybeCount,
		&userResponse,
	)

	if err == sql.ErrNoRows {
		return nil, fmt.Errorf("event not found")
	}
	if err != nil {
		return nil, fmt.Errorf("failed to query event: %v", err)
	}

	if userResponse.Valid {
		event.UserResponse = userResponse.String
	}

	return &event, nil
}

// RespondToEvent creates or updates a user's response to an event
func RespondToEvent(db *sql.DB, eventID, userID int, response string) error {
	// Validate response
	if response != "going" && response != "not_going" && response != "maybe" {
		return fmt.Errorf("invalid response: must be 'going', 'not_going', or 'maybe'")
	}

	query := `
		INSERT INTO event_responses (event_id, user_id, response)
		VALUES (?, ?, ?)
		ON CONFLICT(event_id, user_id)
		DO UPDATE SET response = excluded.response, created_at = CURRENT_TIMESTAMP
	`

	_, err := db.Exec(query, eventID, userID, response)
	if err != nil {
		return fmt.Errorf("failed to respond to event: %v", err)
	}

	return nil
}

// DeleteEvent deletes an event (only creator can delete)
func DeleteEvent(db *sql.DB, eventID int) error {
	query := `DELETE FROM events WHERE id = ?`

	result, err := db.Exec(query, eventID)
	if err != nil {
		return fmt.Errorf("failed to delete event: %v", err)
	}

	rowsAffected, err := result.RowsAffected()
	if err != nil {
		return fmt.Errorf("failed to get rows affected: %v", err)
	}

	if rowsAffected == 0 {
		return fmt.Errorf("event not found")
	}

	return nil
}

// GetEventResponders returns lists of users who responded to an event
func GetEventResponders(db *sql.DB, eventID int) (map[string][]User, error) {
	query := `
		SELECT u.id, u.email, u.first_name, u.last_name, er.response
		FROM event_responses er
		JOIN users u ON er.user_id = u.id
		WHERE er.event_id = ?
		ORDER BY er.created_at ASC
	`

	rows, err := db.Query(query, eventID)
	if err != nil {
		return nil, fmt.Errorf("failed to query responders: %v", err)
	}
	defer rows.Close()

	responders := map[string][]User{
		"going":     {},
		"not_going": {},
		"maybe":     {},
	}

	for rows.Next() {
		var user User
		var response string

		err := rows.Scan(&user.ID, &user.Email, &user.FirstName, &user.LastName, &response)
		if err != nil {
			return nil, fmt.Errorf("failed to scan responder: %v", err)
		}

		responders[response] = append(responders[response], user)
	}

	return responders, nil
}
