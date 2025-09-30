package models

import (
	"database/sql"
	"time"
)

// User represents a user
type User struct {
	ID        int       `json:"id"`
	Email     string    `json:"email"`
	Password  string    `json:"-"` // Don't send password to frontend
	FirstName string    `json:"first_name"`
	LastName  string    `json:"last_name"`
	Nickname  string    `json:"nickname"`
	IsPublic  bool      `json:"is_public"`
	CreatedAt time.Time `json:"created_at"`
}

// GetUserByID gets user from database by ID
func GetUserByID(database *sql.DB, userID int) (*User, error) {
	var user User
	query := `SELECT id, email, first_name, last_name, nickname, is_public, created_at
			  FROM users WHERE id = ?`

	err := database.QueryRow(query, userID).Scan(
		&user.ID, &user.Email, &user.FirstName, &user.LastName,
		&user.Nickname, &user.IsPublic, &user.CreatedAt,
	)
	if err != nil {
		return nil, err
	}
	return &user, nil
}

// GetUserByEmail gets user by email (for login)
func GetUserByEmail(database *sql.DB, email string) (*User, error) {
	var user User
	query := `SELECT id, email, password, first_name, last_name, nickname, is_public, created_at
			  FROM users WHERE email = ?`

	err := database.QueryRow(query, email).Scan(
		&user.ID, &user.Email, &user.Password, &user.FirstName, &user.LastName,
		&user.Nickname, &user.IsPublic, &user.CreatedAt,
	)
	if err != nil {
		return nil, err
	}
	return &user, nil
}

// GetAllUsers gets all users (for testing)
func GetAllUsers(database *sql.DB) ([]User, error) {
	query := `SELECT id, email, first_name, last_name, nickname, is_public, created_at
			  FROM users ORDER BY created_at DESC`

	rows, err := database.Query(query)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	var users []User
	for rows.Next() {
		var user User
		err := rows.Scan(
			&user.ID, &user.Email, &user.FirstName, &user.LastName,
			&user.Nickname, &user.IsPublic, &user.CreatedAt,
		)
		if err != nil {
			return nil, err
		}
		users = append(users, user)
	}
	return users, nil
}