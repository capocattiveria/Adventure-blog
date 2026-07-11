package middleware

import (
	"net"
	"net/http"
	"sync"
	"time"
)

// rateLimiter is a per-key sliding-window counter. In-memory only — fine for
// a single backend instance (this project's current deployment shape); a
// multi-replica deployment behind a load balancer would need a shared store
// (e.g. Redis, already provisioned in docker-compose but not otherwise used
// by the Go backend yet) so all instances see the same attempt counts.
type rateLimiter struct {
	mu       sync.Mutex
	attempts map[string][]time.Time
	limit    int
	window   time.Duration
}

func newRateLimiter(limit int, window time.Duration) *rateLimiter {
	return &rateLimiter{attempts: make(map[string][]time.Time), limit: limit, window: window}
}

func (rl *rateLimiter) allow(key string) bool {
	rl.mu.Lock()
	defer rl.mu.Unlock()

	cutoff := time.Now().Add(-rl.window)
	kept := rl.attempts[key][:0]
	for _, t := range rl.attempts[key] {
		if t.After(cutoff) {
			kept = append(kept, t)
		}
	}

	if len(kept) >= rl.limit {
		rl.attempts[key] = kept
		return false
	}

	rl.attempts[key] = append(kept, time.Now())
	return true
}

// RateLimit rejects a client with 429 once it exceeds limit requests within
// window, identified by remote IP. Intended for auth endpoints (login,
// register), which have no other protection against unlimited password
// guessing/account-creation spam.
//
// Caveat: r.RemoteAddr is the direct TCP peer. Behind a reverse proxy (nginx,
// Caddy, a cloud load balancer) that's the proxy's IP, not the real client
// — every request would share one bucket unless the deployment is set up to
// pass/trust a real-client header (e.g. X-Forwarded-For) and this is updated
// to read it. Blindly trusting that header without knowing which proxy set
// it is itself spoofable, so that wiring is deployment-specific and left out
// here on purpose.
func RateLimit(limit int, window time.Duration) func(http.Handler) http.Handler {
	rl := newRateLimiter(limit, window)
	return func(next http.Handler) http.Handler {
		return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			key := r.RemoteAddr
			if host, _, err := net.SplitHostPort(r.RemoteAddr); err == nil {
				key = host
			}
			if !rl.allow(key) {
				http.Error(w, "too many requests, try again later", http.StatusTooManyRequests)
				return
			}
			next.ServeHTTP(w, r)
		})
	}
}
