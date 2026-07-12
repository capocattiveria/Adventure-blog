package repository

import (
	"context"
	"time"

	"adventure-blog/internal/model"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
)

// PostRepository handles all SQL queries for the posts table.
type PostRepository struct {
	pool *pgxpool.Pool
}

// NewPostRepository creates a PostRepository with the given connection pool.
func NewPostRepository(pool *pgxpool.Pool) *PostRepository {
	return &PostRepository{pool: pool}
}

// ListPublishedPage returns one page of published posts, newest first,
// alongside the total number of published posts (for computing page count).
// tagSlug narrows the result to posts carrying that tag; pass "" for no
// filter. year/month narrow to posts published in that calendar year and/or
// month; pass 0 for no filter. All three filters combine with AND, so e.g.
// tagSlug="montagna", year=2026, month=7 means "tagged montagna AND
// published in July 2026", not any one of the three.
// Two queries rather than a COUNT(*) OVER() window — that trick returns no
// row (and so no count) once offset lands past the last page, which is
// exactly the case callers most need a correct total for.
// content is intentionally excluded — it is only needed on the single-post page.
func (r *PostRepository) ListPublishedPage(ctx context.Context, limit, offset int, tagSlug string, year, month int) ([]model.Post, int, error) {
	const countFilters = `
		AND ($1 = '' OR EXISTS (
			SELECT 1 FROM post_tags pt
			JOIN tags t ON t.id = pt.tag_id
			WHERE pt.post_id = posts.id AND t.slug = $1
		))
		AND ($2 = 0 OR EXTRACT(YEAR FROM published_at)::int = $2)
		AND ($3 = 0 OR EXTRACT(MONTH FROM published_at)::int = $3)
	`
	const pageFilters = `
		AND ($3 = '' OR EXISTS (
			SELECT 1 FROM post_tags pt
			JOIN tags t ON t.id = pt.tag_id
			WHERE pt.post_id = posts.id AND t.slug = $3
		))
		AND ($4 = 0 OR EXTRACT(YEAR FROM published_at)::int = $4)
		AND ($5 = 0 OR EXTRACT(MONTH FROM published_at)::int = $5)
	`

	var total int
	if err := r.pool.QueryRow(ctx, `
		SELECT COUNT(*) FROM posts
		WHERE published_at IS NOT NULL `+countFilters,
		tagSlug, year, month,
	).Scan(&total); err != nil {
		return nil, 0, err
	}

	rows, err := r.pool.Query(ctx, `
		SELECT id, author_id, title, slug, description, thumbnail_url, published_at, created_at, updated_at
		FROM posts
		WHERE published_at IS NOT NULL `+pageFilters+`
		ORDER BY published_at DESC
		LIMIT $1 OFFSET $2
	`, limit, offset, tagSlug, year, month)
	if err != nil {
		return nil, 0, err
	}
	defer rows.Close()

	var posts []model.Post
	for rows.Next() {
		var p model.Post
		if err := rows.Scan(
			&p.ID, &p.AuthorID, &p.Title, &p.Slug,
			&p.Description, &p.ThumbnailURL, &p.PublishedAt,
			&p.CreatedAt, &p.UpdatedAt,
		); err != nil {
			return nil, 0, err
		}
		posts = append(posts, p)
	}
	return posts, total, rows.Err()
}

// ListPublishedYears returns every calendar year that has at least one
// published post, newest first — powers the year filter's dropdown options.
func (r *PostRepository) ListPublishedYears(ctx context.Context) ([]int, error) {
	rows, err := r.pool.Query(ctx, `
		SELECT DISTINCT EXTRACT(YEAR FROM published_at)::int AS year
		FROM posts
		WHERE published_at IS NOT NULL
		ORDER BY year DESC
	`)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	var years []int
	for rows.Next() {
		var y int
		if err := rows.Scan(&y); err != nil {
			return nil, err
		}
		years = append(years, y)
	}
	return years, rows.Err()
}

// ListAll returns every post regardless of published state, newest first.
// Admin-only — used by the dashboard to manage drafts alongside published posts.
func (r *PostRepository) ListAll(ctx context.Context) ([]model.Post, error) {
	rows, err := r.pool.Query(ctx, `
		SELECT id, author_id, title, slug, description, thumbnail_url, published_at, created_at, updated_at
		FROM posts
		ORDER BY created_at DESC
	`)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	var posts []model.Post
	for rows.Next() {
		var p model.Post
		if err := rows.Scan(
			&p.ID, &p.AuthorID, &p.Title, &p.Slug,
			&p.Description, &p.ThumbnailURL, &p.PublishedAt,
			&p.CreatedAt, &p.UpdatedAt,
		); err != nil {
			return nil, err
		}
		posts = append(posts, p)
	}
	return posts, rows.Err()
}

// GetByID returns a single published post, including its content.
// Returns pgx.ErrNoRows if the post doesn't exist or isn't published.
func (r *PostRepository) GetByID(ctx context.Context, id string) (*model.Post, error) {
	var p model.Post
	err := r.pool.QueryRow(ctx, `
		SELECT id, author_id, title, slug, description, content, thumbnail_url, published_at, created_at, updated_at
		FROM posts
		WHERE id = $1 AND published_at IS NOT NULL
	`, id).Scan(
		&p.ID, &p.AuthorID, &p.Title, &p.Slug,
		&p.Description, &p.Content, &p.ThumbnailURL,
		&p.PublishedAt, &p.CreatedAt, &p.UpdatedAt,
	)
	if err != nil {
		return nil, err
	}
	return &p, nil
}

// GetByIDAny returns a single post regardless of published state, including
// its content. Admin-only — used so drafts can be opened for editing.
func (r *PostRepository) GetByIDAny(ctx context.Context, id string) (*model.Post, error) {
	var p model.Post
	err := r.pool.QueryRow(ctx, `
		SELECT id, author_id, title, slug, description, content, thumbnail_url, published_at, created_at, updated_at
		FROM posts
		WHERE id = $1
	`, id).Scan(
		&p.ID, &p.AuthorID, &p.Title, &p.Slug,
		&p.Description, &p.Content, &p.ThumbnailURL,
		&p.PublishedAt, &p.CreatedAt, &p.UpdatedAt,
	)
	if err != nil {
		return nil, err
	}
	return &p, nil
}

// Update overwrites a post's editable fields. published_at is cleared when
// publish is false; set to now the first time publish becomes true; left
// untouched if the post was already published (so editing doesn't bump its
// position in the published feed).
func (r *PostRepository) Update(ctx context.Context, id, title string, description *string, content string, publish bool) (*model.Post, error) {
	var p model.Post
	err := r.pool.QueryRow(ctx, `
		UPDATE posts
		SET title = $2,
		    description = $3,
		    content = $4,
		    published_at = CASE
		        WHEN $5 = false THEN NULL
		        WHEN published_at IS NULL THEN NOW()
		        ELSE published_at
		    END
		WHERE id = $1
		RETURNING id, author_id, title, slug, description, content, thumbnail_url, published_at, created_at, updated_at
	`, id, title, description, content, publish).Scan(
		&p.ID, &p.AuthorID, &p.Title, &p.Slug,
		&p.Description, &p.Content, &p.ThumbnailURL,
		&p.PublishedAt, &p.CreatedAt, &p.UpdatedAt,
	)
	if err != nil {
		return nil, err
	}
	return &p, nil
}

// Create inserts a new post. publishedAt is set to now when publish is true,
// otherwise the post is saved as a draft (published_at NULL).
func (r *PostRepository) Create(ctx context.Context, authorID, title, slug string, description *string, content string, publish bool) (*model.Post, error) {
	var publishedAt *time.Time
	if publish {
		now := time.Now()
		publishedAt = &now
	}

	var p model.Post
	err := r.pool.QueryRow(ctx, `
		INSERT INTO posts (author_id, title, slug, description, content, published_at)
		VALUES ($1, $2, $3, $4, $5, $6)
		RETURNING id, author_id, title, slug, description, content, thumbnail_url, published_at, created_at, updated_at
	`, authorID, title, slug, description, content, publishedAt).Scan(
		&p.ID, &p.AuthorID, &p.Title, &p.Slug,
		&p.Description, &p.Content, &p.ThumbnailURL,
		&p.PublishedAt, &p.CreatedAt, &p.UpdatedAt,
	)
	if err != nil {
		return nil, err
	}
	return &p, nil
}

// Delete removes a post. post_images rows cascade-delete automatically
// (ON DELETE CASCADE on the FK) — the caller is responsible for removing
// the actual image files from disk, since that's outside the database.
// Returns pgx.ErrNoRows if the post doesn't exist.
func (r *PostRepository) Delete(ctx context.Context, id string) error {
	tag, err := r.pool.Exec(ctx, `DELETE FROM posts WHERE id = $1`, id)
	if err != nil {
		return err
	}
	if tag.RowsAffected() == 0 {
		return pgx.ErrNoRows
	}
	return nil
}

// ExistsByID reports whether a post exists, regardless of published state.
// Unlike GetByID, this includes drafts — needed so images can be attached
// to a post before it's published.
func (r *PostRepository) ExistsByID(ctx context.Context, id string) (bool, error) {
	var exists bool
	err := r.pool.QueryRow(ctx, `SELECT EXISTS(SELECT 1 FROM posts WHERE id = $1)`, id).Scan(&exists)
	return exists, err
}
