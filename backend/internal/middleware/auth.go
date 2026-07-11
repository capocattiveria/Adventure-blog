package middleware

import (
	"context"
	"fmt"
	"net/http"
	"os"
	"strings"

	"github.com/golang-jwt/jwt/v5"
)

// contextKey is a distinct type (not string) for context values so keys from
// this package can never collide with keys another package might set.
type contextKey string

// UserIDKey and UserEmailKey are the context keys Auth/OptionalAuth populate
// from the JWT's "sub"/"email" claims. Handlers read them back via
// r.Context().Value(UserIDKey).(string) — see handler.PostHandler.Create for
// an example.
const UserIDKey contextKey = "userID"
const UserEmailKey contextKey = "userEmail"

// JWTSecret returns the configured JWT signing/verification key. ok is false
// if JWT_SECRET isn't set — every caller (signing in handler.generateJWT,
// verifying here) must fail closed in that case. There is deliberately no
// hardcoded fallback: a fallback key baked into the source is a key any
// reader of the repo also has, which would let anyone forge valid tokens
// (including admin ones) the moment JWT_SECRET is ever misconfigured to be
// empty in a real deployment.
func JWTSecret() (string, bool) {
	secret := os.Getenv("JWT_SECRET")
	return secret, secret != ""
}

// Auth requires a valid JWT — rejects the request with 401 if missing/invalid.
func Auth(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		claims, ok := parseClaims(r)
		if !ok {
			http.Error(w, "unauthorized", http.StatusUnauthorized)
			return
		}
		next.ServeHTTP(w, r.WithContext(withClaims(r.Context(), claims)))
	})
}

// OptionalAuth attaches user context when a valid token is present, but never
// rejects the request — for routes that behave differently for logged-in
// users (e.g. previewing a draft) while staying accessible to anonymous ones.
func OptionalAuth(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if claims, ok := parseClaims(r); ok {
			r = r.WithContext(withClaims(r.Context(), claims))
		}
		next.ServeHTTP(w, r)
	})
}

// withClaims copies the JWT claims Auth/OptionalAuth care about into ctx.
func withClaims(ctx context.Context, claims jwt.MapClaims) context.Context {
	ctx = context.WithValue(ctx, UserIDKey, claims["sub"])
	ctx = context.WithValue(ctx, UserEmailKey, claims["email"])
	return ctx
}

// parseClaims extracts and validates the Bearer token from the Authorization
// header. Returns ok=false (never an error) for any failure — missing
// header, missing/misconfigured secret, malformed token, wrong signing
// algorithm, bad signature, or expiry — since Auth and OptionalAuth react to
// that the same way regardless of which one it was.
func parseClaims(r *http.Request) (jwt.MapClaims, bool) {
	header := r.Header.Get("Authorization")
	if !strings.HasPrefix(header, "Bearer ") {
		return nil, false
	}
	tokenStr := strings.TrimPrefix(header, "Bearer ")

	secret, ok := JWTSecret()
	if !ok {
		return nil, false
	}

	token, err := jwt.Parse(tokenStr, func(t *jwt.Token) (interface{}, error) {
		// Pin the expected signing method — without this check, the keyfunc
		// hands back the HMAC secret regardless of what algorithm the token
		// header claims to use. That's the classic "algorithm confusion"
		// hole: verifying against a signing method the caller doesn't
		// control is what actually makes the signature check meaningful.
		if _, isHMAC := t.Method.(*jwt.SigningMethodHMAC); !isHMAC {
			return nil, fmt.Errorf("unexpected signing method: %v", t.Header["alg"])
		}
		return []byte(secret), nil
	})
	if err != nil || !token.Valid {
		return nil, false
	}

	claims, ok := token.Claims.(jwt.MapClaims)
	if !ok {
		return nil, false
	}
	return claims, true
}
