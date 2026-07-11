package middleware

import (
	"net/http"
	"os"
	"strings"
)

// RequireAdmin restricts access to emails listed in the ADMIN_EMAILS env var
// (comma-separated). Must run after Auth, which populates UserEmailKey.
func RequireAdmin(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		email, _ := r.Context().Value(UserEmailKey).(string)
		if email == "" || !IsAdminEmail(email) {
			http.Error(w, "forbidden", http.StatusForbidden)
			return
		}
		next.ServeHTTP(w, r)
	})
}

// IsAdminEmail checks email against the ADMIN_EMAILS allowlist. Exported so
// the auth handler can embed the result in the JWT at login time.
func IsAdminEmail(email string) bool {
	for _, allowed := range strings.Split(os.Getenv("ADMIN_EMAILS"), ",") {
		if strings.EqualFold(strings.TrimSpace(allowed), email) {
			return true
		}
	}
	return false
}
