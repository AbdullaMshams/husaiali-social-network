package models

import (
	"database/sql"
	"encoding/json"
	"fmt"
	"log"
)

type Follow struct {
	ID         int    `json:"id"`
	FollowerID int    `json:"follower_id"`
	FollowedID int    `json:"followed_id"`
	Status     string `json:"status"` // "pending", "accepted", "blocked"
	CreatedAt  int64  `json:"created_at"`
}

func AddFollow(db *sql.DB, followerID, followedID int) error {
	_, err := db.Exec(`INSERT OR IGNORE INTO follows (follower_id, followed_id) VALUES (?, ?)`, followerID, followedID)
	return err
}

func RemoveFollow(db *sql.DB, followerID, followedID int) error {
	_, err := db.Exec(`DELETE FROM follows WHERE follower_id = ? AND followed_id = ?`, followerID, followedID)
	return err
}

func FollowUser(db *sql.DB, followerID, followedID int) error {
    fmt.Println("kdjaslfjasljdfihuhewrruf ============")
    var isPublic int
    err := db.QueryRow(`SELECT is_public FROM users WHERE id = ?`, followedID).Scan(&isPublic)
    if err != nil {
        return err
    }

    if isPublic == 0 {
        // Directly follow
        _, err := db.Exec(`INSERT OR IGNORE INTO follows (follower_id, followed_id) VALUES (?, ?)`, followerID, followedID)
        return err
    }

    // Otherwise create a follow request
    _, err = db.Exec(`INSERT OR IGNORE INTO follows (follower_id, followed_id, status) VALUES (?, ?, 'pending')`, followerID, followedID)
    if err != nil {
        return err
    }

    // Store a notification for the followed user so they can see the request later
    follower, ferr := GetUserByID(db, followerID)
    if ferr != nil {
        // not critical, just log
        log.Printf("⚠️ could not fetch follower info for notification: %v", ferr)
        return nil
    }

    payload := map[string]interface{}{
        "follower_id":   followerID,
        "follower_name": follower.FirstName + " " + follower.LastName,
    }
    if follower.AvatarPath.Valid {
        payload["follower_avatar"] = follower.AvatarPath.String
    }
    payloadBytes, _ := json.Marshal(payload)
    println("NOW GOING TO INSERT!!!!!")
    if _, nerr := db.Exec(`INSERT INTO notifications (user_id, actor_id, type, payload) VALUES (?, ?, ?, ?)`, followedID, followerID, "follow_request", string(payloadBytes)); nerr != nil {
        log.Printf("❌ failed to insert notification for follow request: %v", nerr)
        // don't fail the follow creation because of notification insert
    }
    println(followedID, followerID)
    return nil
}

func RespondToFollowRequest(db *sql.DB, followerID, followedID int, accept bool) error {
    if accept {
        tx, err := db.Begin()
        if err != nil {
            return err
        }
        defer tx.Rollback()

        _, err = tx.Exec(`UPDATE follows SET status = 'accepted' WHERE follower_id = ? AND followed_id = ?`, followerID, followedID)
        if err != nil {
            return err
        }

        return tx.Commit()
    }

    _, err := db.Exec(`UPDATE follow_requests SET status = 'declined' WHERE sender_id = ? AND receiver_id = ?`, followerID, followedID)
    return err
}

func UnfollowUser(db *sql.DB, followerID, followedID int) error {
	_, err := db.Exec(`DELETE FROM follows WHERE follower_id = ? AND followed_id = ?`, followerID, followedID)
	return err
}