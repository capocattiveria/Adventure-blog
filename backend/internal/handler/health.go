package handler

import (
	"encoding/json"
	"net/http"
)

// Health handles GET /health. Used by Docker/orchestration healthchecks
// (see the postgres/redis healthcheck pattern in docker-compose.yml) and by
// developers to confirm the API is up before anything else.
func Health(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Content-Type", "application/json")
	json.NewEncoder(w).Encode(map[string]string{"status": "ok"})
}
