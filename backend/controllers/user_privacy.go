package controllers

import (
    "database/sql"
    "encoding/json"
    "net/http"
)

func TogglePrivacyHandler(db *sql.DB) http.HandlerFunc {
    return func(w http.ResponseWriter, r *http.Request) {
        if r.Method != http.MethodPatch {
            http.Error(w, "Method not allowed", http.StatusMethodNotAllowed)
            return
        }

        // Get current user from session
        currentUserId, err := GetAuthenticatedUserID(db, r)
        if err != nil {
            http.Error(w, "Unauthorized", http.StatusUnauthorized)
            return
        }

        var body struct {
            IsPublic bool `json:"isPublic"`
        }
        if err := json.NewDecoder(r.Body).Decode(&body); err != nil {
            http.Error(w, "Invalid body", http.StatusBadRequest)
            return
        }

        // Update DB
        _, err = db.Exec(`UPDATE users SET is_public = ? WHERE id = ?`,
            map[bool]int{true: 1, false: 0}[body.IsPublic], currentUserId)
        if err != nil {
            http.Error(w, "Failed to update", http.StatusInternalServerError)
            return
        }

        // Respond with new state
        w.Header().Set("Content-Type", "application/json")
        json.NewEncoder(w).Encode(map[string]any{"isPublic": body.IsPublic})
    }
}
