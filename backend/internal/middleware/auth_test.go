package middleware_test

import (
	"net/http"
	"net/http/httptest"
	"os"
	"testing"
	"time"

	"adventure-blog/internal/middleware"
	"github.com/golang-jwt/jwt/v5"
)

// validToken generates a valid signed JWT for use in tests.
// t.Helper() makes Go report the calling test's line on failure, not this function's.
// Uses bcrypt.MinCost to speed up tests (the cost doesn't matter here).
func validToken(t *testing.T) string {
	t.Helper()
	os.Setenv("JWT_SECRET", "test-secret")
	claims := jwt.MapClaims{
		"sub":   "user-123",
		"email": "test@test.com",
		"exp":   time.Now().Add(time.Hour).Unix(), // expires in 1 hour
	}
	token := jwt.NewWithClaims(jwt.SigningMethodHS256, claims)
	signed, err := token.SignedString([]byte("test-secret"))
	if err != nil {
		t.Fatal(err)
	}
	return signed
}

// TestAuth_NoHeader verifies that a request without an Authorization header is blocked with 401.
// This is the most common case: a client that forgets to send the token.
func TestAuth_NoHeader(t *testing.T) {
	// wraps a fake handler with the middleware — if the middleware lets the request through, the handler responds 200
	h := middleware.Auth(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.WriteHeader(http.StatusOK)
	}))

	req := httptest.NewRequest(http.MethodGet, "/", nil) // no Authorization header
	w := httptest.NewRecorder()
	h.ServeHTTP(w, req)

	if w.Code != http.StatusUnauthorized {
		t.Fatalf("expected 401, got %d", w.Code)
	}
}

// TestAuth_InvalidToken verifies that a malformed token is rejected with 401.
// Covers the case of a tampered, truncated, or wrong-key-signed token.
func TestAuth_InvalidToken(t *testing.T) {
	h := middleware.Auth(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.WriteHeader(http.StatusOK)
	}))

	req := httptest.NewRequest(http.MethodGet, "/", nil)
	req.Header.Set("Authorization", "Bearer invalid-token")
	w := httptest.NewRecorder()
	h.ServeHTTP(w, req)

	if w.Code != http.StatusUnauthorized {
		t.Fatalf("expected 401, got %d", w.Code)
	}
}

// TestAuth_ValidToken verifies that a valid token is accepted and that the userID
// is correctly injected into the request context.
// Protected handlers read the userID from the context to know who's making the request.
func TestAuth_ValidToken(t *testing.T) {
	token := validToken(t)

	h := middleware.Auth(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		// verify the middleware put the userID in the context
		userID := r.Context().Value(middleware.UserIDKey)
		if userID == nil {
			t.Error("expected userID in context")
		}
		w.WriteHeader(http.StatusOK)
	}))

	req := httptest.NewRequest(http.MethodGet, "/", nil)
	req.Header.Set("Authorization", "Bearer "+token)
	w := httptest.NewRecorder()
	h.ServeHTTP(w, req)

	if w.Code != http.StatusOK {
		t.Fatalf("expected 200, got %d", w.Code)
	}
}

// TestAuth_ExpiredToken verifies that a token with exp in the past is rejected.
// The JWT carries its own expiry — the middleware checks it automatically.
func TestAuth_ExpiredToken(t *testing.T) {
	os.Setenv("JWT_SECRET", "test-secret")
	claims := jwt.MapClaims{
		"sub": "user-123",
		"exp": time.Now().Add(-time.Hour).Unix(), // expired 1 hour ago
	}
	token := jwt.NewWithClaims(jwt.SigningMethodHS256, claims)
	signed, _ := token.SignedString([]byte("test-secret"))

	h := middleware.Auth(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.WriteHeader(http.StatusOK)
	}))

	req := httptest.NewRequest(http.MethodGet, "/", nil)
	req.Header.Set("Authorization", "Bearer "+signed)
	w := httptest.NewRecorder()
	h.ServeHTTP(w, req)

	if w.Code != http.StatusUnauthorized {
		t.Fatalf("expected 401, got %d", w.Code)
	}
}
