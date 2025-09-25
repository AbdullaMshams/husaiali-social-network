package db

import (
	"log"
)

// SeedTestUsers creates some test users in the database
func SeedTestUsers() error {
	// Check if users already exist
	var count int
	err := DB.QueryRow("SELECT COUNT(*) FROM users").Scan(&count)
	if err != nil {
		return err
	}

	if count > 0 {
		log.Println("ℹ️  Test users already exist, skipping seeding")
		return nil
	}

	// Create test users
	users := []struct {
		email     string
		password  string
		firstName string
		lastName  string
		dob       string
		nickname  string
		aboutMe   string
		isPublic  bool
	}{
		{
			email:     "alice@example.com",
			password:  "password123", // In real app, this would be hashed
			firstName: "Alice",
			lastName:  "Johnson",
			dob:       "1995-05-15",
			nickname:  "alice_j",
			aboutMe:   "Love coding and coffee ☕",
			isPublic:  true,
		},
		{
			email:     "bob@example.com",
			password:  "password123",
			firstName: "Bob",
			lastName:  "Smith",
			dob:       "1992-08-20",
			nickname:  "bob_smith",
			aboutMe:   "Gamer and tech enthusiast 🎮",
			isPublic:  true,
		},
		{
			email:     "carol@example.com",
			password:  "password123",
			firstName: "Carol",
			lastName:  "Williams",
			dob:       "1998-12-03",
			nickname:  "carol_w",
			aboutMe:   "Artist and designer 🎨",
			isPublic:  false,
		},
		{
			email:     "david@example.com",
			password:  "password123",
			firstName: "David",
			lastName:  "Brown",
			dob:       "1990-03-18",
			nickname:  "dave_b",
			aboutMe:   "Music lover and guitarist 🎸",
			isPublic:  true,
		},
	}

	query := `
		INSERT INTO users (email, password, first_name, last_name, dob, nickname, about_me, is_public)
		VALUES (?, ?, ?, ?, ?, ?, ?, ?)
	`

	for _, user := range users {
		_, err := DB.Exec(query,
			user.email, user.password, user.firstName, user.lastName,
			user.dob, user.nickname, user.aboutMe, user.isPublic,
		)
		if err != nil {
			return err
		}
	}

	log.Println("✅ Test users created successfully")
	log.Println("📝 Test users:")
	log.Println("   - Alice (ID: 1) - alice@example.com")
	log.Println("   - Bob   (ID: 2) - bob@example.com")
	log.Println("   - Carol (ID: 3) - carol@example.com")
	log.Println("   - David (ID: 4) - david@example.com")

	return nil
}

// CreateTestNotification creates a test notification
func CreateTestNotification(userID, actorID int, notificationType, content string) error {
	query := `
		INSERT INTO notifications (user_id, actor_id, type, payload, is_read)
		VALUES (?, ?, ?, ?, 0)
	`
	_, err := DB.Exec(query, userID, actorID, notificationType, content)
	return err
}