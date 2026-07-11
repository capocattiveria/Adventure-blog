package model

import "time"

// User is a registered account. There is no role/is_admin column — "admin"
// is decided at request/login time by checking Email against the
// ADMIN_EMAILS env var (see middleware.IsAdminEmail), not stored here.
//
// PasswordHash is tagged json:"-" so it's never serialized into an API
// response, even by accident.
type User struct {
	ID           string    `json:"id"`
	Email        string    `json:"email"`
	PasswordHash string    `json:"-"`
	CreatedAt    time.Time `json:"created_at"`
}
