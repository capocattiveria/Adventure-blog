package handler

import (
	"context"
	"crypto/rand"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"log"
	"net/http"
	"os"
	"path"
	"path/filepath"
	"strconv"
	"strings"
	"time"

	"adventure-blog/internal/middleware"
	"adventure-blog/internal/model"
	"adventure-blog/internal/slug"

	"github.com/go-chi/chi/v5"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"
)

const (
	maxImageUploadSize   = 25 << 20 // 25MB — comfortably covers modern phone camera photos
	slugCollisionRetries = 3

	defaultPageSize = 10
	maxPageSize     = 100
)

// allowedImageTypes maps a sniffed MIME type to the file extension we store it under.
// Never trust the client-declared Content-Type — this is checked against the
// actual file bytes via http.DetectContentType.
var allowedImageTypes = map[string]string{
	"image/jpeg": ".jpg",
	"image/png":  ".png",
	"image/webp": ".webp",
	"image/gif":  ".gif",
}

// PostStore defines the DB operations PostHandler needs for posts.
// An interface (rather than *repository.PostRepository directly) so tests
// can inject a fake without touching a real database.
type PostStore interface {
	ListPublishedPage(ctx context.Context, limit, offset int) ([]model.Post, int, error)
	ListAll(ctx context.Context) ([]model.Post, error)
	GetByID(ctx context.Context, id string) (*model.Post, error)
	GetByIDAny(ctx context.Context, id string) (*model.Post, error)
	Create(ctx context.Context, authorID, title, slug string, description *string, content string, publish bool) (*model.Post, error)
	Update(ctx context.Context, id, title string, description *string, content string, publish bool) (*model.Post, error)
	ExistsByID(ctx context.Context, id string) (bool, error)
	Delete(ctx context.Context, id string) error
}

// ImageStore defines the DB operations PostHandler needs for a post's
// image gallery.
type ImageStore interface {
	ListByPostID(ctx context.Context, postID string) ([]model.PostImage, error)
	Create(ctx context.Context, postID, path string, position int) (*model.PostImage, error)
	Delete(ctx context.Context, postID, id string) (string, error)
}

// PostHandler serves every /posts and /admin/posts route.
type PostHandler struct {
	posts      PostStore
	images     ImageStore
	uploadsDir string // where UploadImage writes files; also what the static /uploads/* route in server.go serves from
}

// NewPostHandler creates a PostHandler with its dependencies injected.
func NewPostHandler(posts PostStore, images ImageStore, uploadsDir string) *PostHandler {
	return &PostHandler{posts: posts, images: images, uploadsDir: uploadsDir}
}

// attachImages fills in each post's gallery images, in display order.
func (h *PostHandler) attachImages(ctx context.Context, posts []model.Post) error {
	for i := range posts {
		images, err := h.images.ListByPostID(ctx, posts[i].ID)
		if err != nil {
			return err
		}
		posts[i].Images = images
	}
	return nil
}

// postPage is the response shape for GET /posts — the page of posts plus
// enough metadata for the caller to render pagination without guessing at
// how many published posts exist in total.
type postPage struct {
	Posts      []model.Post `json:"posts"`
	Page       int          `json:"page"`
	TotalPages int          `json:"total_pages"`
	Total      int          `json:"total"`
}

// parsePagination reads page/limit query params, falling back to sane
// defaults for anything missing or out of range rather than erroring —
// GET /posts is public and unauthenticated, so a malformed value should
// just behave like it wasn't sent.
func parsePagination(r *http.Request) (page, limit int) {
	page = 1
	if v, err := strconv.Atoi(r.URL.Query().Get("page")); err == nil && v > 0 {
		page = v
	}

	limit = defaultPageSize
	if v, err := strconv.Atoi(r.URL.Query().Get("limit")); err == nil && v > 0 && v <= maxPageSize {
		limit = v
	}

	return page, limit
}

// List handles GET /posts.
// Public endpoint — returns one page of published posts.
func (h *PostHandler) List(w http.ResponseWriter, r *http.Request) {
	page, limit := parsePagination(r)

	posts, total, err := h.posts.ListPublishedPage(r.Context(), limit, (page-1)*limit)
	if err != nil {
		http.Error(w, "internal error", http.StatusInternalServerError)
		return
	}

	if err := h.attachImages(r.Context(), posts); err != nil {
		http.Error(w, "internal error", http.StatusInternalServerError)
		return
	}

	// return an empty array instead of null when there are no posts
	if posts == nil {
		posts = []model.Post{}
	}

	totalPages := (total + limit - 1) / limit
	if totalPages < 1 {
		totalPages = 1
	}

	w.Header().Set("Content-Type", "application/json")
	json.NewEncoder(w).Encode(postPage{Posts: posts, Page: page, TotalPages: totalPages, Total: total})
}

// ListAll handles GET /admin/posts. Protected — admin only.
// Returns every post regardless of published state, for the dashboard's
// post management list.
func (h *PostHandler) ListAll(w http.ResponseWriter, r *http.Request) {
	posts, err := h.posts.ListAll(r.Context())
	if err != nil {
		http.Error(w, "internal error", http.StatusInternalServerError)
		return
	}

	if err := h.attachImages(r.Context(), posts); err != nil {
		http.Error(w, "internal error", http.StatusInternalServerError)
		return
	}

	if posts == nil {
		posts = []model.Post{}
	}

	w.Header().Set("Content-Type", "application/json")
	json.NewEncoder(w).Encode(posts)
}

// Get handles GET /posts/{id}.
// Public for published posts. With OptionalAuth, any logged-in user (not
// just admins) can also open a draft — e.g. to preview it before publishing.
func (h *PostHandler) Get(w http.ResponseWriter, r *http.Request) {
	id := chi.URLParam(r, "id")

	_, authenticated := r.Context().Value(middleware.UserIDKey).(string)

	var post *model.Post
	var err error
	if authenticated {
		post, err = h.posts.GetByIDAny(r.Context(), id)
	} else {
		post, err = h.posts.GetByID(r.Context(), id)
	}
	if err != nil {
		http.Error(w, "post not found", http.StatusNotFound)
		return
	}

	images, err := h.images.ListByPostID(r.Context(), post.ID)
	if err != nil {
		http.Error(w, "internal error", http.StatusInternalServerError)
		return
	}
	post.Images = images

	w.Header().Set("Content-Type", "application/json")
	json.NewEncoder(w).Encode(post)
}

type createPostRequest struct {
	Title       string `json:"title"`
	Description string `json:"description"`
	Content     string `json:"content"`
	Publish     bool   `json:"publish"`
}

// Create handles POST /posts. Protected — admin only.
// New posts are saved as drafts unless "publish" is true.
func (h *PostHandler) Create(w http.ResponseWriter, r *http.Request) {
	var req createPostRequest
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		http.Error(w, "invalid request", http.StatusBadRequest)
		return
	}

	// An empty title is allowed here (unlike Update) so the frontend can
	// silently create an empty draft the moment the "new post" editor opens
	// — this gives inline image uploads a real post id to attach to before
	// the admin has typed anything. The editor's title field is still
	// marked required in the UI for the normal manual-save path.
	req.Title = strings.TrimSpace(req.Title)
	if req.Title == "" {
		req.Title = "Untitled draft"
	}

	authorID, _ := r.Context().Value(middleware.UserIDKey).(string)

	var description *string
	if d := strings.TrimSpace(req.Description); d != "" {
		description = &d
	}

	baseSlug := slug.Generate(req.Title)
	if baseSlug == "" {
		baseSlug = "post"
	}

	var post *model.Post
	var err error
	candidate := baseSlug
	for attempt := 0; attempt < slugCollisionRetries; attempt++ {
		post, err = h.posts.Create(r.Context(), authorID, req.Title, candidate, description, req.Content, req.Publish)
		if err == nil {
			break
		}

		var pgErr *pgconn.PgError
		if !errors.As(err, &pgErr) || pgErr.Code != "23505" {
			http.Error(w, "internal error", http.StatusInternalServerError)
			return
		}

		suffix, hexErr := randomHex(3)
		if hexErr != nil {
			http.Error(w, "internal error", http.StatusInternalServerError)
			return
		}
		candidate = baseSlug + "-" + suffix
	}
	if err != nil {
		http.Error(w, "a post with this title already exists, try a different one", http.StatusConflict)
		return
	}

	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(http.StatusCreated)
	json.NewEncoder(w).Encode(post)
}

// GetAny handles GET /admin/posts/{id}. Protected — admin only.
// Unlike Get, this includes drafts — needed to open one for editing.
func (h *PostHandler) GetAny(w http.ResponseWriter, r *http.Request) {
	id := chi.URLParam(r, "id")

	post, err := h.posts.GetByIDAny(r.Context(), id)
	if err != nil {
		http.Error(w, "post not found", http.StatusNotFound)
		return
	}

	images, err := h.images.ListByPostID(r.Context(), post.ID)
	if err != nil {
		http.Error(w, "internal error", http.StatusInternalServerError)
		return
	}
	post.Images = images

	w.Header().Set("Content-Type", "application/json")
	json.NewEncoder(w).Encode(post)
}

type updatePostRequest struct {
	Title       string `json:"title"`
	Description string `json:"description"`
	Content     string `json:"content"`
	Publish     bool   `json:"publish"`
}

// Update handles PUT /admin/posts/{id}. Protected — admin only.
func (h *PostHandler) Update(w http.ResponseWriter, r *http.Request) {
	id := chi.URLParam(r, "id")

	var req updatePostRequest
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		http.Error(w, "invalid request", http.StatusBadRequest)
		return
	}

	req.Title = strings.TrimSpace(req.Title)
	if req.Title == "" {
		http.Error(w, "title is required", http.StatusBadRequest)
		return
	}

	var description *string
	if d := strings.TrimSpace(req.Description); d != "" {
		description = &d
	}

	post, err := h.posts.Update(r.Context(), id, req.Title, description, req.Content, req.Publish)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			http.Error(w, "post not found", http.StatusNotFound)
			return
		}
		http.Error(w, "internal error", http.StatusInternalServerError)
		return
	}

	images, err := h.images.ListByPostID(r.Context(), post.ID)
	if err != nil {
		http.Error(w, "internal error", http.StatusInternalServerError)
		return
	}
	post.Images = images

	w.Header().Set("Content-Type", "application/json")
	json.NewEncoder(w).Encode(post)
}

// Delete handles DELETE /admin/posts/{id}. Protected — admin only.
// Removes the post (post_images rows cascade automatically) and best-effort
// deletes its image files from disk — a leftover orphan file is harmless,
// so a cleanup failure is logged but doesn't fail the request.
func (h *PostHandler) Delete(w http.ResponseWriter, r *http.Request) {
	id := chi.URLParam(r, "id")

	// fetch image paths before deleting — post_images rows will be gone
	// once the post row is deleted (ON DELETE CASCADE)
	images, err := h.images.ListByPostID(r.Context(), id)
	if err != nil {
		http.Error(w, "internal error", http.StatusInternalServerError)
		return
	}

	if err := h.posts.Delete(r.Context(), id); err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			http.Error(w, "post not found", http.StatusNotFound)
			return
		}
		http.Error(w, "internal error", http.StatusInternalServerError)
		return
	}

	for _, img := range images {
		p := filepath.Join(h.uploadsDir, filepath.FromSlash(img.Path))
		if err := os.Remove(p); err != nil && !os.IsNotExist(err) {
			log.Printf("delete post %s: failed to remove image file %s: %v", id, p, err)
		}
	}

	w.WriteHeader(http.StatusNoContent)
}

// DeleteImage handles DELETE /admin/posts/{id}/images/{imageId}. Protected —
// admin only. Removes a single gallery image (DB row + file on disk) without
// touching the rest of the post — lets the editor drop an image it just
// uploaded, or any other image already in the gallery.
func (h *PostHandler) DeleteImage(w http.ResponseWriter, r *http.Request) {
	postID := chi.URLParam(r, "id")
	imageID := chi.URLParam(r, "imageId")

	path, err := h.images.Delete(r.Context(), postID, imageID)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			http.Error(w, "image not found", http.StatusNotFound)
			return
		}
		http.Error(w, "internal error", http.StatusInternalServerError)
		return
	}

	p := filepath.Join(h.uploadsDir, filepath.FromSlash(path))
	if err := os.Remove(p); err != nil && !os.IsNotExist(err) {
		log.Printf("delete image %s: failed to remove file %s: %v", imageID, p, err)
	}

	w.WriteHeader(http.StatusNoContent)
}

// UploadImage handles POST /posts/{id}/images. Protected — admin only.
// Accepts a multipart form with an "image" file field and an optional
// "position" field controlling display order in the gallery.
func (h *PostHandler) UploadImage(w http.ResponseWriter, r *http.Request) {
	postID := chi.URLParam(r, "id")

	exists, err := h.posts.ExistsByID(r.Context(), postID)
	if err != nil {
		http.Error(w, "internal error", http.StatusInternalServerError)
		return
	}
	if !exists {
		http.Error(w, "post not found", http.StatusNotFound)
		return
	}

	r.Body = http.MaxBytesReader(w, r.Body, maxImageUploadSize)
	if err := r.ParseMultipartForm(maxImageUploadSize); err != nil {
		http.Error(w, fmt.Sprintf("image too large (max %dMB)", maxImageUploadSize/(1<<20)), http.StatusBadRequest)
		return
	}

	file, _, err := r.FormFile("image")
	if err != nil {
		http.Error(w, "missing image file", http.StatusBadRequest)
		return
	}
	defer file.Close()

	sniff := make([]byte, 512)
	n, err := file.Read(sniff)
	if err != nil && err != io.EOF {
		http.Error(w, "internal error", http.StatusInternalServerError)
		return
	}
	ext, ok := allowedImageTypes[http.DetectContentType(sniff[:n])]
	if !ok {
		http.Error(w, "unsupported image type", http.StatusBadRequest)
		return
	}
	if _, err := file.Seek(0, io.SeekStart); err != nil {
		http.Error(w, "internal error", http.StatusInternalServerError)
		return
	}

	position := 0
	if posStr := r.FormValue("position"); posStr != "" {
		if p, err := strconv.Atoi(posStr); err == nil {
			position = p
		}
	}

	relPath, err := h.saveImageFile(file, ext)
	if err != nil {
		http.Error(w, "internal error", http.StatusInternalServerError)
		return
	}

	img, err := h.images.Create(r.Context(), postID, relPath, position)
	if err != nil {
		http.Error(w, "internal error", http.StatusInternalServerError)
		return
	}

	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(http.StatusCreated)
	json.NewEncoder(w).Encode(img)
}

// saveImageFile writes an uploaded image under uploadsDir, sharded by
// year/month, and returns its path relative to uploadsDir (forward slashes,
// matching the convention documented on post_images.path).
func (h *PostHandler) saveImageFile(r io.Reader, ext string) (string, error) {
	now := time.Now()
	year, month := now.Format("2006"), now.Format("01")

	dir := filepath.Join(h.uploadsDir, year, month)
	if err := os.MkdirAll(dir, 0o755); err != nil {
		return "", err
	}

	name, err := randomHex(16)
	if err != nil {
		return "", err
	}
	filename := name + ext

	dest, err := os.Create(filepath.Join(dir, filename))
	if err != nil {
		return "", err
	}
	defer dest.Close()

	if _, err := io.Copy(dest, r); err != nil {
		return "", err
	}

	return path.Join(year, month, filename), nil
}

// randomHex returns a cryptographically random hex string of n bytes
// (2n hex characters) — used for opaque image filenames and slug-collision
// suffixes so nothing is derived from user-controlled input.
func randomHex(n int) (string, error) {
	b := make([]byte, n)
	if _, err := rand.Read(b); err != nil {
		return "", err
	}
	return hex.EncodeToString(b), nil
}
