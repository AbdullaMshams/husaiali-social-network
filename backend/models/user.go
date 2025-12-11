package models

import (
	"database/sql"
	"log"
	"time"

	"github.com/gofrs/uuid"
	"golang.org/x/crypto/bcrypt"
)

// User represents a user
type User struct {
	ID           int    `json:"id"`
	Email        string `json:"email"`
	PasswordHash string `json:"-"`
	FirstName    string `json:"firstName"`
	LastName     string `json:"lastName"`
	DateOfBirth  string `json:"dateOfBirth"`
	// Using pointers for nullable fields for cleaner JSON output
	Nickname   *string `json:"nickname"`
	AboutMe    *string `json:"aboutMe"`
	AvatarPath *string `json:"avatarPath"`
	// Using bool for cleaner representation of 0/1
	IsPublic       bool      `json:"isPublic"`
	FollowersCount int       `json:"followersCount"`
	FollowingCount int       `json:"followingCount"`
	PendingCount   int       `json:"pendingCount"`
	PostsCount     int       `json:"postsCount"`
	CreatedAt      time.Time `json:"createdAt"`
}

// Session struct
type Session struct {
	UUID   string
	UserID int
	Expiry time.Time
}

// AUTHENTICATION

func HashPassword(password string) (string, error) {
	bytes, err := bcrypt.GenerateFromPassword([]byte(password), bcrypt.DefaultCost)
	return string(bytes), err
}

func (u *User) CheckPassword(password string) bool {
	err := bcrypt.CompareHashAndPassword([]byte(u.PasswordHash), []byte(password))
	return err == nil
}

// USER CRUD

func CreateUser(db *sql.DB, user *User) error {
	hashedPassword, err := HashPassword(user.PasswordHash)
	if err != nil {
		return err
	}
	user.PasswordHash = hashedPassword

	// Convert nullable fields
	nickname := sql.NullString{String: "", Valid: false}
	if user.Nickname != nil {
		nickname = sql.NullString{String: *user.Nickname, Valid: true}
	}

	aboutMe := sql.NullString{String: "", Valid: false}
	if user.AboutMe != nil {
		aboutMe = sql.NullString{String: *user.AboutMe, Valid: true}
	}

	avatarPath := sql.NullString{String: "", Valid: false}
	if user.AvatarPath != nil {
		avatarPath = sql.NullString{String: *user.AvatarPath, Valid: true}
	}

	// Convert bool to INT (1 or 0)
	isPublicInt := 0
	if user.IsPublic {
		isPublicInt = 1
	}

	result, err := db.Exec(`
        INSERT INTO users(
            email, password_hash, first_name, last_name, date_of_birth, 
            nickname, about_me, avatar, is_public
        ) VALUES(?,?,?,?,?,?,?,?,?)
    `,
		user.Email,
		user.PasswordHash,
		user.FirstName,
		user.LastName,
		user.DateOfBirth,
		nickname,
		aboutMe,
		avatarPath,
		isPublicInt,
	)

	if err != nil {
		log.Printf("Error creating user: %v", err)
		return err
	}

	newID, err := result.LastInsertId()
	if err != nil {
		log.Printf("Could not retrieve last insert ID: %v", err)
	} else {
		user.ID = int(newID)
	}

	return nil
}

// USER RETRIEVAL

// GetUserByEmail - Used for login authentication
func GetUserByEmail(db *sql.DB, email string) (*User, error) {
	var user User
	var nickname sql.NullString
	var aboutMe sql.NullString
	var avatarPath sql.NullString
	var isPublicInt int

	query := `
        SELECT 
            id, email, password_hash, first_name, last_name, date_of_birth, 
            nickname, about_me, avatar, is_public, created_at
        FROM users 
        WHERE email = ?`

	err := db.QueryRow(query, email).Scan(
		&user.ID, &user.Email, &user.PasswordHash, &user.FirstName, &user.LastName,
		&user.DateOfBirth, &nickname, &aboutMe, &avatarPath,
		&isPublicInt, &user.CreatedAt,
	)
	if err != nil {
		return nil, err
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

	return &user, nil
}

// GetUserByID - Fast query for session validation and internal checks
func GetUserByID(db *sql.DB, userID int) (*User, error) {
	var user User
	var nickname sql.NullString
	var aboutMe sql.NullString
	var avatarPath sql.NullString
	var isPublicInt int

	query := `
        SELECT 
            id, email, password_hash, first_name, last_name, date_of_birth, 
            nickname, about_me, avatar, is_public, created_at
        FROM users 
        WHERE id = ?`

	err := db.QueryRow(query, userID).Scan(
		&user.ID, &user.Email, &user.PasswordHash, &user.FirstName, &user.LastName,
		&user.DateOfBirth, &nickname, &aboutMe, &avatarPath,
		&isPublicInt, &user.CreatedAt,
	)
	if err != nil {
		return nil, err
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

	return &user, nil
}

// USER PROFILE (Heavy Query - For Profile Pages)

// GetUserProfileByID - Full profile data with follower/post counts
func GetUserProfileByID(db *sql.DB, userID int) (*User, error) {
	var user User
	var nickname sql.NullString
	var aboutMe sql.NullString
	var avatarPath sql.NullString
	var isPublicInt int

	query := `
        SELECT 
            u.id, u.email, u.password_hash, u.first_name, u.last_name, u.date_of_birth,
            u.nickname, u.about_me, u.avatar, u.is_public, u.created_at,

            -- Followers Count (Accepted)
            COALESCE((SELECT COUNT(*) FROM follows WHERE followee_id = u.id AND status = 'accepted'), 0),

            -- Following Count (Accepted)
            COALESCE((SELECT COUNT(*) FROM follows WHERE follower_id = u.id AND status = 'accepted'), 0),

            -- Pending Requests (Received)
            COALESCE((SELECT COUNT(*) FROM follows WHERE followee_id = u.id AND status = 'pending'), 0),

            -- Posts Count (Safe if posts table doesn't exist yet)
            COALESCE((SELECT COUNT(*) FROM posts WHERE user_id = u.id), 0)

        FROM users u
        WHERE u.id = ?
    `

	err := db.QueryRow(query, userID).Scan(
		&user.ID, &user.Email, &user.PasswordHash, &user.FirstName, &user.LastName,
		&user.DateOfBirth, &nickname, &aboutMe, &avatarPath, &isPublicInt,
		&user.CreatedAt, &user.FollowersCount, &user.FollowingCount,
		&user.PendingCount, &user.PostsCount,
	)

	if err != nil {
		return nil, err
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

	return &user, nil
}

// checks if a nickname is free to use
func IsNicknameAvailable(db *sql.DB, nickname string) (bool, error) {
	var count int

	err := db.QueryRow("SELECT COUNT(1) FROM users WHERE nickname = ?", nickname).Scan(&count)
	if err != nil {
		return false, err
	}
	// If count == 0, nickname is available (true). Otherwise, taken (false).
	return count == 0, nil
}

// checks if an email is free to use
func IsEmailAvailable(db *sql.DB, email string) (bool, error) {
	var count int

	err := db.QueryRow("SELECT COUNT(1) FROM users WHERE email = ?", email).Scan(&count)
	if err != nil {
		return false, err
	}
	// If count == 0, email is available (true). Otherwise, taken (false).
	return count == 0, nil
}

// FOLLOW SYSTEM

// CheckFollowStatus returns "none", "pending", "accepted", or "declined"
func CheckFollowStatus(db *sql.DB, followerID, followeeID int) (string, error) {
	var status string
	err := db.QueryRow(`
        SELECT status FROM follows 
        WHERE follower_id = ? AND followee_id = ?`,
		followerID, followeeID).Scan(&status)

	if err == sql.ErrNoRows {
		return "none", nil
	}
	if err != nil {
		return "", err
	}
	return status, nil
}

// USER LISTING

// GetAllUsers - Returns list of all users (FIXED: removed password_hash from scan)
func GetAllUsers(db *sql.DB) ([]User, error) {
	query := `
        SELECT 
            id, email, first_name, last_name, date_of_birth, 
            nickname, about_me, avatar, is_public, created_at
        FROM users 
        ORDER BY created_at DESC`

	rows, err := db.Query(query)
	if err != nil {
		return nil, err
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
			return nil, err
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
	return users, nil
}

// SESSION MANAGEMENT

func CreateSession(db *sql.DB, userID int) (*Session, error) {
	sessionUUID := uuid.Must(uuid.NewV4()).String()
	expiry := time.Now().Add(24 * time.Hour)

	_, err := db.Exec(`INSERT INTO sessions (uuid, user_id, expiry) VALUES (?,?,?)`,
		sessionUUID, userID, expiry)
	if err != nil {
		return nil, err
	}

	return &Session{
		UUID:   sessionUUID,
		UserID: userID,
		Expiry: expiry,
	}, nil
}

func GetSessionByUUID(db *sql.DB, sessionUUID string) (*Session, error) {
	var session Session
	query := `SELECT uuid, user_id, expiry FROM sessions WHERE uuid = ? AND expiry > ?`

	err := db.QueryRow(query, sessionUUID, time.Now()).Scan(
		&session.UUID, &session.UserID, &session.Expiry,
	)
	if err != nil {
		return nil, err
	}
	return &session, nil
}

func DeleteSession(db *sql.DB, sessionUUID string) error {
	query := `DELETE FROM sessions WHERE uuid = ?`
	_, err := db.Exec(query, sessionUUID)
	return err
}
