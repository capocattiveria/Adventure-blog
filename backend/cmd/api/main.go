// Command api is the Adventure Blog backend's HTTP entrypoint. It wires up
// the database connection and hands off routing to the internal/server package.
package main

import (
	"log"
	"net/http"
	"os"

	"adventure-blog/internal/db"
	"adventure-blog/internal/server"
)

// Regenerate the OpenAPI spec in backend/docs after changing any handler
// annotation, request/response type or route: `go generate ./...`.
// The swag version is pinned so everyone (and CI) generates identical output.
//
//go:generate go run github.com/swaggo/swag/cmd/swag@v1.16.6 init -g cmd/api/main.go -d ../../ -o ../../docs --outputTypes go,json,yaml

// @title       Adventure Blog API
// @version     1.0
// @description REST API of the Adventure Blog. Errors are returned as plain text, not JSON.
// @BasePath    /
//
// @securityDefinitions.apikey BearerAuth
// @in                         header
// @name                       Authorization
// @description                Type "Bearer " followed by the JWT returned by POST /auth/login. Admin routes also require the account's email to be in ADMIN_EMAILS.
func main() {
	// falls back to the docker-compose default so `go run` works out of the
	// box in the devcontainer without extra setup
	databaseURL := os.Getenv("DATABASE_URL")
	if databaseURL == "" {
		databaseURL = "postgres://adventure:adventure_secret@postgres:5432/adventure_blog?sslmode=disable"
	}

	pool, err := db.Connect(databaseURL)
	if err != nil {
		log.Fatal(err)
	}
	defer pool.Close()

	srv := server.New(pool)
	log.Println("server listening on :8080")
	log.Fatal(http.ListenAndServe(":8080", srv))
}
