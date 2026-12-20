// Package server assembles the chi router: middleware, dependency wiring
// (repositories -> handlers), and the full route table. internal/handler
// packages only know about interfaces (PostStore, ImageStore, UserStore);
// this is the one place that connects them to real Postgres-backed
// repositories.
package server

import (
	"net/http"
	"os"
	"time"

	_ "adventure-blog/docs" // registers the generated OpenAPI spec (go generate ./...)
	"adventure-blog/internal/handler"
	custommiddleware "adventure-blog/internal/middleware"
	"adventure-blog/internal/repository"

	"github.com/go-chi/chi/v5"
	"github.com/go-chi/chi/v5/middleware"
	"github.com/go-chi/cors"
	"github.com/jackc/pgx/v5/pgxpool"
	httpSwagger "github.com/swaggo/http-swagger/v2"
)

// New builds the HTTP router and wires all dependencies together.
// It receives the DB connection pool and injects it into each handler.
func New(pool *pgxpool.Pool) http.Handler {
	// read allowed origin from env so it can be changed per environment
	// without recompiling (e.g. production frontend URL)
	allowedOrigin := os.Getenv("CORS_ORIGIN")
	if allowedOrigin == "" {
		allowedOrigin = "http://localhost:3000"
	}

	uploadsDir := os.Getenv("UPLOADS_DIR")
	if uploadsDir == "" {
		uploadsDir = "./uploads"
	}

	r := chi.NewRouter()

	/**********************************************************************************************
	* CORS
	* must be the first middleware so preflight OPTIONS requests
	* are handled before any auth or business logic runs
	**********************************************************************************************/
	r.Use(cors.Handler(cors.Options{
		AllowedOrigins: []string{allowedOrigin},
		AllowedMethods: []string{"GET", "POST", "PUT", "DELETE", "OPTIONS"},
		AllowedHeaders: []string{"Authorization", "Content-Type"},
	}))

	// Chi router middleware.
	r.Use(middleware.Logger)
	r.Use(middleware.Recoverer)

	/*********************************************************************************************/
	/* HANDLERS																					 */
	/*********************************************************************************************/
	userRepo := repository.NewUserRepository(pool)
	authHandler := handler.NewAuthHandler(userRepo)

	postRepo := repository.NewPostRepository(pool)
	postImageRepo := repository.NewPostImageRepository(pool)
	tagRepo := repository.NewTagRepository(pool)
	postHandler := handler.NewPostHandler(postRepo, postImageRepo, tagRepo, uploadsDir)

	// Swagger UI + spec (/docs/doc.json), opt-in via ENABLE_DOCS=true so a
	// production deploy doesn't expose the API map unless explicitly asked to.
	if os.Getenv("ENABLE_DOCS") == "true" {
		r.Get("/docs", func(w http.ResponseWriter, r *http.Request) {
			http.Redirect(w, r, "/docs/index.html", http.StatusMovedPermanently)
		})
		r.Get("/docs/*", httpSwagger.Handler(httpSwagger.URL("/docs/doc.json")))
	}

	// public routes — no authentication required
	r.Get("/health", handler.Health)
	r.Get("/posts", postHandler.List)
	r.Get("/posts/years", postHandler.ListYears)
	r.Get("/tags", postHandler.ListTags)
	r.Get("/tags/{slug}", postHandler.GetTag)

	// optional auth: a logged-in user (any account, not just admin) can also
	// open a draft here, e.g. to preview it before publishing
	r.With(custommiddleware.OptionalAuth).Get("/posts/{id}", postHandler.Get)

	// serves uploaded post images (paths stored in post_images.path are relative
	// to uploadsDir, e.g. "2026/07/abc123.jpg" -> GET /uploads/2026/07/abc123.jpg)
	r.Handle("/uploads/*", http.StripPrefix("/uploads/", http.FileServer(http.Dir(uploadsDir))))

	r.Route("/auth", func(r chi.Router) {
		// 10 attempts per 5 minutes per IP — loose enough not to lock out a
		// user mistyping their password a few times, tight enough to make
		// brute-forcing a password or spamming account creation impractical.
		r.Use(custommiddleware.RateLimit(10, 5*time.Minute))
		r.Post("/register", authHandler.Register)
		r.Post("/login", authHandler.Login)
	})

	// protected routes — JWT + admin allowlist applied to the whole group
	r.Group(func(r chi.Router) {
		r.Use(custommiddleware.Auth)
		r.Use(custommiddleware.RequireAdmin)
		r.Post("/posts", postHandler.Create)
		r.Post("/posts/{id}/images", postHandler.UploadImage)
		r.Get("/admin/posts", postHandler.ListAll)
		r.Get("/admin/posts/{id}", postHandler.GetAny)
		r.Put("/admin/posts/{id}", postHandler.Update)
		r.Delete("/admin/posts/{id}", postHandler.Delete)
		r.Delete("/admin/posts/{id}/images/{imageId}", postHandler.DeleteImage)
	})

	return r
}
