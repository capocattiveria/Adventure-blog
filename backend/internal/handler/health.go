package handler

import (
	"encoding/json"
	"net/http"
)

// healthResponse is a named type so the OpenAPI spec can describe the body.
type healthResponse struct {
	Status string `json:"status"`
}

// Health handles GET /health. Used by Docker/orchestration healthchecks
// (see the postgres healthcheck pattern in docker-compose.yml) and by
// developers to confirm the API is up before anything else.
//
// @Summary     Liveness check
// @Tags        health
// @Produce     json
// @Success     200 {object} healthResponse
// @Router      /health [get]
func Health(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Content-Type", "application/json")
	json.NewEncoder(w).Encode(healthResponse{Status: "ok"})
}
