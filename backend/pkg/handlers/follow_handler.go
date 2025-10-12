package handlers

import (
	"database/sql"
	"encoding/json"
	"net/http"
	"social-network-backend/backend/pkg/models"
	"strconv"
)

func FollowUserHandler(db *sql.DB) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		followerID := 1 // get from auth middleware later
		followedID, _ := strconv.Atoi(r.URL.Query().Get("id"))

		err := models.FollowUser(db, followerID, followedID)
		if err != nil {
			http.Error(w, err.Error(), 400)
			return
		}

		json.NewEncoder(w).Encode(map[string]string{"status": "ok"})
	}
}
