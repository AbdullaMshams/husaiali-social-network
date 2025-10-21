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
    ID           int            `json:"id"`
    Email        string         `json:"email"`
    PasswordHash string         `json:"-" db:"password_hash"`// CRITICAL: Omit from JSON output
    FirstName    string         `json:"firstName"`
    LastName     string         `json:"lastName"`
    DateOfBirth  string         `json:"dateOfBirth"`
    Nickname     sql.NullString `json:"nickname"`
    AboutMe      sql.NullString `json:"aboutMe"`
    AvatarPath   sql.NullString `json:"avatarPath"`
    IsPublic     int            `json:"isPublic"` // Changed type to INT and JSON tag to camelCase
    CreatedAt    time.Time      `json:"createdAt"`
}

// Session struct
type Session struct {
    UUID   string
    UserID int
    Expiry time.Time
}

// authentication and password shitting 

func HashPassword(password string) (string, error) {
    bytes, err := bcrypt.GenerateFromPassword([]byte(password), bcrypt.DefaultCost)
    return string(bytes), err
}

func (u *User) CheckPassword(password string) bool {
    err := bcrypt.CompareHashAndPassword([]byte(u.PasswordHash), []byte(password))
    return err == nil
}

// creating and getting the user from db..

func CreateUser(db *sql.DB, user *User) error { // Correct signature
    hashedPassword, err := HashPassword(user.PasswordHash)
    if err != nil {
        return err
    }
    user.PasswordHash = hashedPassword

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
        user.Nickname,
        user.AboutMe,
        user.AvatarPath,
        user.IsPublic,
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

// GetUserByEmail gets user by email (for login)
func GetUserByEmail(db *sql.DB, email string) (*User, error) { // Correct signature
    var user User
    query := `
        SELECT 
            id, email, password_hash, first_name, last_name, date_of_birth, 
            nickname, about_me, avatar, is_public, created_at
        FROM users 
        WHERE email = ?`

    err := db.QueryRow(query, email).Scan( // Using passed 'db' argument
        &user.ID,
        &user.Email,
        &user.PasswordHash,
        &user.FirstName,
        &user.LastName,
        &user.DateOfBirth,
        &user.Nickname,
        &user.AboutMe,
        &user.AvatarPath,
        &user.IsPublic,
        &user.CreatedAt,
    )
    if err != nil {
        return nil, err
    }
    return &user, nil
}

// GetUserByID gets user from database by ID (Updated to fetch all fields)
func GetUserByID(db *sql.DB, userID int) (*User, error) { // Corrected signature
    var user User
    query := `
        SELECT 
            id, email, password_hash, first_name, last_name, date_of_birth, 
            nickname, about_me, avatar, is_public, created_at
        FROM users WHERE id = ?`

    err := db.QueryRow(query, userID).Scan( // Using passed 'db' argument
        &user.ID,
        &user.Email,
        &user.PasswordHash,
        &user.FirstName,
        &user.LastName,
        &user.DateOfBirth,
        &user.Nickname,
        &user.AboutMe,
        &user.AvatarPath,
        &user.IsPublic,
        &user.CreatedAt,
    )
    if err != nil {
        return nil, err
    }
    return &user, nil
}

// GetAllUsers gets all users (Updated signature and query to fetch all fields)
func GetAllUsers(db *sql.DB) ([]User, error) { // Corrected signature
    query := `
        SELECT 
            id, email, first_name, last_name, date_of_birth, 
            nickname, about_me, avatar, is_public, created_at
        FROM users ORDER BY created_at DESC`

    rows, err := db.Query(query) // Using passed 'db' argument
    if err != nil {
        return nil, err
    }
    defer rows.Close()

    var users []User
    for rows.Next() {
        var user User
        err := rows.Scan(
            &user.ID,
            &user.Email,
            &user.PasswordHash,
            &user.FirstName,
            &user.LastName,
            &user.DateOfBirth,
            &user.Nickname,
            &user.AboutMe,
            &user.AvatarPath,
            &user.IsPublic,
            &user.CreatedAt,
        )
        if err != nil {
            return nil, err
        }
        users = append(users, user)
    }
    return users, nil
}

// and here is the session things..

func CreateSession(db *sql.DB, userID int) (*Session, error) {
    sessionUUID := uuid.Must(uuid.NewV4()).String()

    expiry := time.Now().Add(24 * time.Hour)

    _, err := db.Exec(`INSERT INTO sessions (uuid, user_id, expiry) VALUES (?,?,?)`, sessionUUID, userID, expiry)
    if err != nil {
        return nil, err
    }

    return &Session{
        UUID:   sessionUUID,
        UserID: userID,
        Expiry: expiry,
    }, nil
}

func GetSessionByUUID(db *sql.DB, sessionUUID string) (*Session, error) { // Corrected argument name
    var session Session
    query := `SELECT uuid, user_id, expiry FROM sessions WHERE uuid = ? AND expiry > ?`

    err := db.QueryRow(query, sessionUUID, time.Now()).Scan( // Using passed 'db' argument
        &session.UUID, &session.UserID, &session.Expiry,
    )
    if err != nil {
        return nil, err
    }
    return &session, nil
}

func DeleteSession(db *sql.DB, sessionUUID string) error { // Corrected argument name
    query := `DELETE FROM sessions WHERE uuid = ?`
    _, err := db.Exec(query, sessionUUID) // Using passed 'db' argument
    return err
}