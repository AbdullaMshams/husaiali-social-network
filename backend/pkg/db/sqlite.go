package db

import (
	"database/sql"
	"fmt"
	"log"

	"github.com/golang-migrate/migrate/v4"
	"github.com/golang-migrate/migrate/v4/database/sqlite3"
	"github.com/golang-migrate/migrate/v4/source/file"
	_ "github.com/mattn/go-sqlite3"
)

var DB *sql.DB

// Initialize sets up the database connection and runs migrations
func Initialize(dbPath string, migrationPath string) (*sql.DB, error) { 
    var err error

	// Open SQLite connection with settings for concurrent access
	// _busy_timeout: wait up to 5000ms if database is locked
	// _journal_mode=WAL: Write-Ahead Logging for better concurrency
	// _foreign_keys=on: enable foreign key constraints
	DB, err = sql.Open("sqlite3", dbPath+"?_foreign_keys=on&_busy_timeout=5000&_journal_mode=WAL")
	if err != nil {
		return DB, fmt.Errorf("failed to open database: %v", err)
	}

	// Configure connection pool for concurrent WebSocket connections
	DB.SetMaxOpenConns(25)  // Maximum 25 open connections
	DB.SetMaxIdleConns(5)   // Keep 5 idle connections
	DB.SetConnMaxLifetime(0) // Connections never expire

	// Test the connection
	if err = DB.Ping(); err != nil {
		return nil, fmt.Errorf("failed to ping database: %v", err)
	}

    log.Println("✅ Database connection established")

    // Run migrations
    if err = runMigrations(migrationPath); err != nil {
        // Return nil for the DB connection, and the error
        return nil, fmt.Errorf("failed to run migrations: %v", err)
    }

    log.Println("✅ Database migrations completed")
    
    // RETURN the established connection along with nil error
    return DB, nil 
}

// runMigrations applies all pending database migrations
func runMigrations(migrationPath string) error {
	driver, err := sqlite3.WithInstance(DB, &sqlite3.Config{})
	if err != nil {
		return fmt.Errorf("could not create migration driver: %v", err)
	}

	fileSource, err := (&file.File{}).Open(migrationPath)
	if err != nil {
		return fmt.Errorf("could not open migration files: %v", err)
	}

	m, err := migrate.NewWithInstance("file", fileSource, "sqlite3", driver)
	if err != nil {
		return fmt.Errorf("could not create migrate instance: %v", err)
	}

	// Apply all up migrations
	if err := m.Up(); err != nil && err != migrate.ErrNoChange {
		return fmt.Errorf("could not apply migrations: %v", err)
	}

	log.Println("✅ All migrations applied successfully")
	return nil
}

// Close closes the database connection
func Close() error {
	if DB != nil {
		return DB.Close()
	}
	return nil
}

// Helper functions for common database operations

// GetUserByID retrieves a user by their ID
func GetUserByID(userID int) (*User, error) {
	var user User
	query := `
		SELECT id, email, first_name, last_name, nickname, avatar, is_public, created_at
		FROM users WHERE id = ?
	`
	err := DB.QueryRow(query, userID).Scan(
		&user.ID, &user.Email, &user.FirstName, &user.LastName,
		&user.Nickname, &user.Avatar, &user.IsPublic, &user.CreatedAt,
	)
	if err != nil {
		return nil, err
	}
	return &user, nil
}

// GetUserByEmail retrieves a user by their email
func GetUserByEmail(email string) (*User, error) {
	var user User
	query := `
		SELECT id, email, password, first_name, last_name, nickname, avatar, is_public, created_at
		FROM users WHERE email = ?
	`
	err := DB.QueryRow(query, email).Scan(
		&user.ID, &user.Email, &user.Password, &user.FirstName, &user.LastName,
		&user.Nickname, &user.Avatar, &user.IsPublic, &user.CreatedAt,
	)
	if err != nil {
		return nil, err
	}
	return &user, nil
}