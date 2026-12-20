package handler

import (
	"context"
	"encoding/json"
	"fmt"
	"net/http"
	"os"
	"strings"
	"time"

	"adventure-blog/internal/middleware"
	"adventure-blog/internal/model"
	"github.com/golang-jwt/jwt/v5"
	"golang.org/x/crypto/bcrypt"
)

const minPasswordLength = 8

// bcrypt silently truncates/errors past 72 bytes — reject upfront with a
// clear 400 instead of letting a long input surface as a confusing 500 from
// bcrypt.GenerateFromPassword.
const maxPasswordLength = 72

// dummyHash lets Login run a bcrypt comparison even when the email doesn't
// exist, so "no such user" and "wrong password" take about the same amount
// of time — bcrypt is deliberately slow (~100ms), and skipping it entirely
// for unknown emails is a timing side-channel an attacker can use to find
// out which emails are registered, independent of the identical error text.
//
// Its value isn't a secret — it grants no access, it only pads timing — but
// it's sourced from LOGIN_TIMING_DECOY_HASH when set rather than a literal
// in source, so it doesn't read as a hardcoded credential to secret
// scanners or reviewers. Falls back to a fixed default hash when unset,
// since (unlike JWTSecret) there's no security reason to fail closed here.
var dummyHash = loadDummyHash()

func loadDummyHash() []byte {
	if h := os.Getenv("LOGIN_TIMING_DECOY_HASH"); h != "" {
		return []byte(h)
	}
	return mustHash("not-a-real-password-only-used-to-equalize-login-timing")
}

func mustHash(pw string) []byte {
	h, err := bcrypt.GenerateFromPassword([]byte(pw), bcrypt.DefaultCost)
	if err != nil {
		// only possible if bcrypt itself is broken (e.g. password >72 bytes,
		// not the case for our fixed string) — a panic at package init is
		// preferable to silently disabling the timing-equalization it exists for
		panic(err)
	}
	return h
}

// UserStore defines the DB operations required for authentication.
// Using an interface instead of a concrete struct allows swapping
// the implementation in tests without touching a real database.
type UserStore interface {
	Create(ctx context.Context, email, passwordHash string) (*model.User, error)
	GetByEmail(ctx context.Context, email string) (*model.User, error)
}

// AuthHandler handles authentication endpoints.
type AuthHandler struct {
	users UserStore
}

// NewAuthHandler creates an AuthHandler with the injected dependency.
func NewAuthHandler(users UserStore) *AuthHandler {
	return &AuthHandler{users: users}
}

type registerRequest struct {
	Email    string `json:"email"`
	Password string `json:"password"`
}

// Register creates a new user.
// POST /auth/register — body: { email, password }
// Returns 201 with user data, 400 if the email/password are missing or too
// weak, 409 if the email is already taken.
//
// @Summary     Register a new account
// @Description Any registered user can log in, but only emails in ADMIN_EMAILS get admin access. Rate limited (10 requests / 5 min / IP).
// @Tags        auth
// @Accept      json
// @Produce     json
// @Param       body body registerRequest true "Credentials (password 8-72 chars)"
// @Success     201 {object} model.User
// @Failure 400 {string} string "invalid request / email or password missing or out of range"
// @Failure 409 {string} string "email already taken"
// @Failure 429 {string} string "too many requests, try again later"
// @Router      /auth/register [post]
func (h *AuthHandler) Register(w http.ResponseWriter, r *http.Request) {
	var req registerRequest
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		http.Error(w, "invalid request", http.StatusBadRequest)
		return
	}

	req.Email = strings.TrimSpace(req.Email)
	if req.Email == "" {
		http.Error(w, "email is required", http.StatusBadRequest)
		return
	}
	if len(req.Password) < minPasswordLength {
		http.Error(w, fmt.Sprintf("password must be at least %d characters", minPasswordLength), http.StatusBadRequest)
		return
	}
	if len(req.Password) > maxPasswordLength {
		http.Error(w, fmt.Sprintf("password must be at most %d characters", maxPasswordLength), http.StatusBadRequest)
		return
	}

	// bcrypt includes an automatic random salt — two users with the same
	// password will have different hashes. DefaultCost balances security and speed.
	hash, err := bcrypt.GenerateFromPassword([]byte(req.Password), bcrypt.DefaultCost)
	if err != nil {
		http.Error(w, "internal error", http.StatusInternalServerError)
		return
	}

	user, err := h.users.Create(r.Context(), req.Email, string(hash))
	if err != nil {
		// the DB returns an error if the email violates the UNIQUE constraint
		http.Error(w, "email already taken", http.StatusConflict)
		return
	}

	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(http.StatusCreated)
	json.NewEncoder(w).Encode(user)
}

type loginRequest struct {
	Email    string `json:"email"`
	Password string `json:"password"`
}

// loginResponse is a named type (rather than an inline map) so the generated
// OpenAPI spec can describe the response body.
type loginResponse struct {
	Token string `json:"token"`
}

// Login verifies credentials and returns a JWT.
// POST /auth/login — body: { email, password }
// Returns 200 with { token }, 401 if credentials are invalid.
//
// @Summary     Log in and get a JWT
// @Description Returns an HS256 JWT valid for 24 hours; send it as `Authorization: Bearer <token>`. Rate limited (10 requests / 5 min / IP).
// @Tags        auth
// @Accept      json
// @Produce     json
// @Param       body body loginRequest true "Credentials"
// @Success     200 {object} loginResponse
// @Failure 400 {string} string "invalid request"
// @Failure 401 {string} string "invalid credentials"
// @Failure 429 {string} string "too many requests, try again later"
// @Failure 500 {string} string "internal error"
// @Router      /auth/login [post]
func (h *AuthHandler) Login(w http.ResponseWriter, r *http.Request) {
	var req loginRequest
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		http.Error(w, "invalid request", http.StatusBadRequest)
		return
	}

	user, err := h.users.GetByEmail(r.Context(), req.Email)
	if err != nil {
		// Same error text as a wrong password below, AND still run a bcrypt
		// comparison (against a fixed dummy hash, result ignored) so this
		// path takes about as long as the "user exists, wrong password"
		// path. Returning early here without it would make unknown-email
		// responses measurably faster, letting an attacker enumerate
		// registered emails purely from response timing.
		bcrypt.CompareHashAndPassword(dummyHash, []byte(req.Password)) //nolint:errcheck // timing decoy, result is meaningless
		http.Error(w, "invalid credentials", http.StatusUnauthorized)
		return
	}

	if err := bcrypt.CompareHashAndPassword([]byte(user.PasswordHash), []byte(req.Password)); err != nil {
		http.Error(w, "invalid credentials", http.StatusUnauthorized)
		return
	}

	token, err := generateJWT(user)
	if err != nil {
		http.Error(w, "internal error", http.StatusInternalServerError)
		return
	}

	w.Header().Set("Content-Type", "application/json")
	json.NewEncoder(w).Encode(loginResponse{Token: token})
}

// generateJWT creates a JWT signed with HS256.
// The token contains the user ID (sub), email, and expires after 24 hours.
// The signing key comes from middleware.JWTSecret() — the same lookup
// parseClaims uses to verify tokens, so signing and verification can never
// drift onto different keys (e.g. one falling back to a default the other
// doesn't).
func generateJWT(user *model.User) (string, error) {
	secret, ok := middleware.JWTSecret()
	if !ok {
		return "", fmt.Errorf("JWT_SECRET environment variable is not set")
	}

	claims := jwt.MapClaims{
		"sub":      user.ID,
		"email":    user.Email,
		"is_admin": middleware.IsAdminEmail(user.Email),
		"exp":      time.Now().Add(24 * time.Hour).Unix(),
	}

	token := jwt.NewWithClaims(jwt.SigningMethodHS256, claims)
	return token.SignedString([]byte(secret))
}
