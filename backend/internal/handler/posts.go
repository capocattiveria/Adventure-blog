package handler

import (
	"context"
	"encoding/json"
	"net/http"

	"adventure-blog/internal/model"

	"github.com/go-chi/chi/v5"
)

type PostStore interface {
	ListPublished(ctx context.Context) ([]model.Post, error)
	GetByID(ctx context.Context, id string) (*model.Post, error)
}

type ImageStore interface {
	ListByPostID(ctx context.Context, postID string) ([]model.PostImage, error)
}

type PostHandler struct {
	posts  PostStore
	images ImageStore
}

func NewPostHandler(posts PostStore, images ImageStore) *PostHandler {
	return &PostHandler{posts: posts, images: images}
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

// List handles GET /posts.
// Public endpoint — returns only published posts.
// Future: when admin auth is in place, admins will also see drafts.
func (h *PostHandler) List(w http.ResponseWriter, r *http.Request) {
	posts, err := h.posts.ListPublished(r.Context())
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

	w.Header().Set("Content-Type", "application/json")
	json.NewEncoder(w).Encode(posts)
}

// Get handles GET /posts/{id}.
// Public endpoint — returns a single published post, including its content.
func (h *PostHandler) Get(w http.ResponseWriter, r *http.Request) {
	id := chi.URLParam(r, "id")

	post, err := h.posts.GetByID(r.Context(), id)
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
