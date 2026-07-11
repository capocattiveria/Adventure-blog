package repository

import (
	"context"

	"adventure-blog/internal/model"
	"github.com/jackc/pgx/v5/pgxpool"
)

// PostImageRepository handles all SQL queries for the post_images table
// (a post's image gallery).
type PostImageRepository struct {
	pool *pgxpool.Pool
}

// NewPostImageRepository creates a PostImageRepository with the given connection pool.
func NewPostImageRepository(pool *pgxpool.Pool) *PostImageRepository {
	return &PostImageRepository{pool: pool}
}

// Create records an uploaded image against a post. path is storage-root-relative
// (e.g. "2026/07/abc123.jpg"), never an absolute filesystem path.
func (r *PostImageRepository) Create(ctx context.Context, postID, path string, position int) (*model.PostImage, error) {
	var img model.PostImage
	err := r.pool.QueryRow(ctx,
		`INSERT INTO post_images (post_id, path, position) VALUES ($1, $2, $3)
		 RETURNING id, post_id, path, position, created_at`,
		postID, path, position,
	).Scan(&img.ID, &img.PostID, &img.Path, &img.Position, &img.CreatedAt)
	if err != nil {
		return nil, err
	}
	return &img, nil
}

// ListByPostID returns a post's gallery images in display order.
func (r *PostImageRepository) ListByPostID(ctx context.Context, postID string) ([]model.PostImage, error) {
	rows, err := r.pool.Query(ctx,
		`SELECT id, post_id, path, position, created_at
		 FROM post_images
		 WHERE post_id = $1
		 ORDER BY position`,
		postID,
	)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	var images []model.PostImage
	for rows.Next() {
		var img model.PostImage
		if err := rows.Scan(&img.ID, &img.PostID, &img.Path, &img.Position, &img.CreatedAt); err != nil {
			return nil, err
		}
		images = append(images, img)
	}
	return images, rows.Err()
}
