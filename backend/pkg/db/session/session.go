package session

import (
	"net/http"
	"time"
)


const SessionCookieName= "session_token"

func SetCookie(w http.ResponseWriter,sessionID string, expiry time.Time ){

	http.SetCookie(w, &http.Cookie{
		Name: SessionCookieName,
		Value: sessionID,
		Expires:expiry,
		HttpOnly: true,
		Secure: false,
		Path: "/",
	})
}

func ClearCookie(w http.ResponseWriter){
	http.SetCookie(w, &http.Cookie{
		Name: SessionCookieName,
		Value: "",
		Expires: time.Unix(0,0),
		HttpOnly: true,
		Secure: false,
		Path: "/",
	})
}

func GetSessionIDFromRequest(r *http.Request) (string, error){
	cookie, err := r.Cookie(SessionCookieName)
	if err!= nil {
		return "", err
	}

	return cookie.Value, nil
}