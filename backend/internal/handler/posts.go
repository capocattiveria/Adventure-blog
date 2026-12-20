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
	ListPublishedPage(ctx context.Context, limit, offset int, tagSlug string, year, month int) ([]model.Post, int, error)
	ListPublishedYears(ctx context.Context) ([]int, error)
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

// TagStore defines the DB operations PostHandler needs for tags.
type TagStore interface {
	ListAll(ctx context.Context) ([]model.Tag, error)
	ListByPostID(ctx context.Context, postID string) ([]model.Tag, error)
	GetBySlug(ctx context.Context, tagSlug string) (*model.Tag, error)
	GetOrCreateByNames(ctx context.Context, names []string) ([]model.Tag, error)
	SetPostTags(ctx context.Context, postID string, tagIDs []string) error
}

// PostHandler serves every /posts, /admin/posts, and /tags route.
type PostHandler struct {
	posts      PostStore
	images     ImageStore
	tags       TagStore
	uploadsDir string // where UploadImage writes files; also what the static /uploads/* route in server.go serves from
}

// NewPostHandler creates a PostHandler with its dependencies injected.
func NewPostHandler(posts PostStore, images ImageStore, tags TagStore, uploadsDir string) *PostHandler {
	return &PostHandler{posts: posts, images: images, tags: tags, uploadsDir: uploadsDir}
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

// attachTags fills in each post's tags, alphabetically.
func (h *PostHandler) attachTags(ctx context.Context, posts []model.Post) error {
	for i := range posts {
		tags, err := h.tags.ListByPostID(ctx, posts[i].ID)
		if err != nil {
			return err
		}
		posts[i].Tags = tags
	}
	return nil
}

// setPostTags resolves a set of tag names (creating any that don't already
// exist) and assigns exactly that set to post — used by Create and Update,
// which both take the post's full desired tag list, not a delta.
func (h *PostHandler) setPostTags(ctx context.Context, post *model.Post, names []string) error {
	tags, err := h.tags.GetOrCreateByNames(ctx, names)
	if err != nil {
		return err
	}

	seen := make(map[string]bool, len(tags))
	tagIDs := make([]string, 0, len(tags))
	for _, t := range tags {
		if !seen[t.ID] {
			seen[t.ID] = true
			tagIDs = append(tagIDs, t.ID)
		}
	}

	if err := h.tags.SetPostTags(ctx, post.ID, tagIDs); err != nil {
		return err
	}

	// re-fetch rather than reusing `tags` directly: that slice can contain
	// duplicates (two input names resolving to the same tag) and isn't
	// alphabetically ordered like every other post-tags response.
	post.Tags, err = h.tags.ListByPostID(ctx, post.ID)
	return err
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

// parseIntParam reads an integer query param, defaulting to 0 (meaning "no
// filter" to ListPublishedPage) for anything missing or malformed — same
// lenient philosophy as parsePagination, since GET /posts is public and an
// odd value should just behave like it wasn't sent rather than erroring.
func parseIntParam(r *http.Request, key string) int {
	v, err := strconv.Atoi(r.URL.Query().Get(key))
	if err != nil || v < 0 {
		return 0
	}
	return v
}

// List handles GET /posts.
// Public endpoint — returns one page of published posts. Optional ?tag=<slug>,
// ?year=<yyyy>, and ?month=<1-12> narrow the result (combined with AND — see
// PostRepository.ListPublishedPage); an unknown/out-of-range value just
// yields zero results rather than a 404 — GET /tags/{slug} is what a "tag"
// page uses to tell an empty tag apart from one that doesn't exist.
//
// @Summary     List published posts (paginated)
// @Description Public. Post bodies (`content`) are omitted from the list. Filters combine with AND; an unknown value yields an empty page, not a 404. Malformed pagination/filter values are ignored.
// @Tags        posts
// @Produce     json
// @Param       page  query int    false "Page number" default(1) minimum(1)
// @Param       limit query int    false "Page size" default(10) minimum(1) maximum(100)
// @Param       tag   query string false "Tag slug"
// @Param       year  query int    false "Publication year, e.g. 2026"
// @Param       month query int    false "Publication month" minimum(1) maximum(12)
// @Success     200 {object} postPage
// @Failure 500 {string} string "internal error"
// @Router      /posts [get]
func (h *PostHandler) List(w http.ResponseWriter, r *http.Request) {
	page, limit := parsePagination(r)
	tagSlug := r.URL.Query().Get("tag")
	year := parseIntParam(r, "year")
	month := parseIntParam(r, "month")

	posts, total, err := h.posts.ListPublishedPage(r.Context(), limit, (page-1)*limit, tagSlug, year, month)
	if err != nil {
		http.Error(w, "internal error", http.StatusInternalServerError)
		return
	}

	if err := h.attachImages(r.Context(), posts); err != nil {
		http.Error(w, "internal error", http.StatusInternalServerError)
		return
	}
	if err := h.attachTags(r.Context(), posts); err != nil {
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
//
// @Summary     List every post, drafts included
// @Tags        admin
// @Produce     json
// @Security     BearerAuth
// @Success     200 {array} model.Post
// @Failure 401 {string} string "unauthorized"
// @Failure 403 {string} string "forbidden"
// @Failure 500 {string} string "internal error"
// @Router      /admin/posts [get]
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
	if err := h.attachTags(r.Context(), posts); err != nil {
		http.Error(w, "internal error", http.StatusInternalServerError)
		return
	}

	if posts == nil {
		posts = []model.Post{}
	}

	w.Header().Set("Content-Type", "application/json")
	json.NewEncoder(w).Encode(posts)
}

// ListYears handles GET /posts/years. Public endpoint — every calendar year
// with at least one published post, newest first. Powers the year filter's
// dropdown options.
//
// @Summary     Years with at least one published post
// @Tags        posts
// @Produce     json
// @Success     200 {array} int
// @Failure 500 {string} string "internal error"
// @Router      /posts/years [get]
func (h *PostHandler) ListYears(w http.ResponseWriter, r *http.Request) {
	years, err := h.posts.ListPublishedYears(r.Context())
	if err != nil {
		http.Error(w, "internal error", http.StatusInternalServerError)
		return
	}
	if years == nil {
		years = []int{}
	}

	w.Header().Set("Content-Type", "application/json")
	json.NewEncoder(w).Encode(years)
}

// ListTags handles GET /tags. Public endpoint — every tag, alphabetically.
// Used by the admin editor's tag picker and to power any public tag index.
//
// @Summary     List all tags
// @Tags        tags
// @Produce     json
// @Success     200 {array} model.Tag
// @Failure 500 {string} string "internal error"
// @Router      /tags [get]
func (h *PostHandler) ListTags(w http.ResponseWriter, r *http.Request) {
	tags, err := h.tags.ListAll(r.Context())
	if err != nil {
		http.Error(w, "internal error", http.StatusInternalServerError)
		return
	}
	if tags == nil {
		tags = []model.Tag{}
	}

	w.Header().Set("Content-Type", "application/json")
	json.NewEncoder(w).Encode(tags)
}

// GetTag handles GET /tags/{slug}. Public endpoint — resolves a single tag,
// so the /tags/{slug} page can render its name and tell "no posts yet"
// apart from "this tag doesn't exist" (404).
//
// @Summary     Get a tag by slug
// @Tags        tags
// @Produce     json
// @Param       slug path string true "Tag slug"
// @Success     200 {object} model.Tag
// @Failure 404 {string} string "tag not found"
// @Router      /tags/{slug} [get]
func (h *PostHandler) GetTag(w http.ResponseWriter, r *http.Request) {
	tagSlug := chi.URLParam(r, "slug")

	tag, err := h.tags.GetBySlug(r.Context(), tagSlug)
	if err != nil {
		http.Error(w, "tag not found", http.StatusNotFound)
		return
	}

	w.Header().Set("Content-Type", "application/json")
	json.NewEncoder(w).Encode(tag)
}

// Get handles GET /posts/{id}.
// Public for published posts. With OptionalAuth, any logged-in user (not
// just admins) can also open a draft — e.g. to preview it before publishing.
//
// @Summary     Get a post by ID
// @Description Anonymous callers only see published posts. If a valid token is sent (any account, not only admins) drafts are visible too.
// @Tags        posts
// @Produce     json
// @Security    BearerAuth || {}
// @Param       id path string true "Post UUID"
// @Success     200 {object} model.Post
// @Failure 404 {string} string "post not found"
// @Failure 500 {string} string "internal error"
// @Router      /posts/{id} [get]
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

	tags, err := h.tags.ListByPostID(r.Context(), post.ID)
	if err != nil {
		http.Error(w, "internal error", http.StatusInternalServerError)
		return
	}
	post.Tags = tags

	w.Header().Set("Content-Type", "application/json")
	json.NewEncoder(w).Encode(post)
}

type createPostRequest struct {
	Title       string   `json:"title"`
	Description string   `json:"description"`
	Content     string   `json:"content"`
	Publish     bool     `json:"publish"`
	Tags        []string `json:"tags"`
}

// Create handles POST /posts. Protected — admin only.
// New posts are saved as drafts unless "publish" is true.
//
// @Summary     Create a post
// @Description Saved as a draft unless `publish` is true. An empty title becomes "Untitled draft".
// @Tags        admin
// @Accept      json
// @Produce     json
// @Security     BearerAuth
// @Param       body body createPostRequest true "Post data"
// @Success     201 {object} model.Post
// @Failure 400 {string} string "invalid request"
// @Failure 401 {string} string "unauthorized"
// @Failure 403 {string} string "forbidden"
// @Failure 409 {string} string "a post with this title already exists, try a different one"
// @Failure 500 {string} string "internal error"
// @Router      /posts [post]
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

	if err := h.setPostTags(r.Context(), post, req.Tags); err != nil {
		http.Error(w, "internal error", http.StatusInternalServerError)
		return
	}

	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(http.StatusCreated)
	json.NewEncoder(w).Encode(post)
}

// GetAny handles GET /admin/posts/{id}. Protected — admin only.
// Unlike Get, this includes drafts — needed to open one for editing.
//
// @Summary     Get a post by ID, drafts included
// @Tags        admin
// @Produce     json
// @Security     BearerAuth
// @Param       id path string true "Post UUID"
// @Success     200 {object} model.Post
// @Failure 401 {string} string "unauthorized"
// @Failure 403 {string} string "forbidden"
// @Failure 404 {string} string "post not found"
// @Failure 500 {string} string "internal error"
// @Router      /admin/posts/{id} [get]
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

	tags, err := h.tags.ListByPostID(r.Context(), post.ID)
	if err != nil {
		http.Error(w, "internal error", http.StatusInternalServerError)
		return
	}
	post.Tags = tags

	w.Header().Set("Content-Type", "application/json")
	json.NewEncoder(w).Encode(post)
}

type updatePostRequest struct {
	Title       string   `json:"title"`
	Description string   `json:"description"`
	Content     string   `json:"content"`
	Publish     bool     `json:"publish"`
	Tags        []string `json:"tags"`
}

// Update handles PUT /admin/posts/{id}. Protected — admin only.
//
// @Summary     Update a post
// @Description Takes the full desired state: `tags` replaces the post's whole tag set.
// @Tags        admin
// @Accept      json
// @Produce     json
// @Security     BearerAuth
// @Param       id   path string            true "Post UUID"
// @Param       body body updatePostRequest true "Post data"
// @Success     200 {object} model.Post
// @Failure 400 {string} string "invalid request / title is required"
// @Failure 401 {string} string "unauthorized"
// @Failure 403 {string} string "forbidden"
// @Failure 404 {string} string "post not found"
// @Failure 500 {string} string "internal error"
// @Router      /admin/posts/{id} [put]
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

	if err := h.setPostTags(r.Context(), post, req.Tags); err != nil {
		http.Error(w, "internal error", http.StatusInternalServerError)
		return
	}

	w.Header().Set("Content-Type", "application/json")
	json.NewEncoder(w).Encode(post)
}

// Delete handles DELETE /admin/posts/{id}. Protected — admin only.
// Removes the post (post_images rows cascade automatically) and best-effort
// deletes its image files from disk — a leftover orphan file is harmless,
// so a cleanup failure is logged but doesn't fail the request.
//
// @Summary     Delete a post and its image files
// @Tags        admin
// @Security     BearerAuth
// @Param       id path string true "Post UUID"
// @Success     204
// @Failure 401 {string} string "unauthorized"
// @Failure 403 {string} string "forbidden"
// @Failure 404 {string} string "post not found"
// @Failure 500 {string} string "internal error"
// @Router      /admin/posts/{id} [delete]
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
//
// @Summary     Delete a single gallery image
// @Tags        admin
// @Security     BearerAuth
// @Param       id      path string true "Post UUID"
// @Param       imageId path string true "Image UUID"
// @Success     204
// @Failure 401 {string} string "unauthorized"
// @Failure 403 {string} string "forbidden"
// @Failure 404 {string} string "image not found"
// @Failure 500 {string} string "internal error"
// @Router      /admin/posts/{id}/images/{imageId} [delete]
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
//
// @Summary     Upload a gallery image
// @Description Max 25 MB. The type (jpeg/png/webp/gif) is sniffed from the file bytes, the client Content-Type is ignored. The returned `path` is relative: the file is served at `/uploads/{path}`.
// @Tags        admin
// @Accept      mpfd
// @Produce     json
// @Security     BearerAuth
// @Param       id       path     string true  "Post UUID"
// @Param       image    formData file   true  "Image file"
// @Param       position formData int    false "Display order in the gallery (ascending)" default(0)
// @Success     201 {object} model.PostImage
// @Failure 400 {string} string "missing image file / unsupported image type / image too large"
// @Failure 401 {string} string "unauthorized"
// @Failure 403 {string} string "forbidden"
// @Failure 404 {string} string "post not found"
// @Failure 500 {string} string "internal error"
// @Router      /posts/{id}/images [post]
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
