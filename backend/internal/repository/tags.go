package repository

import (
	"context"
	"strings"

	"adventure-blog/internal/model"
	"adventure-blog/internal/slug"

	"github.com/jackc/pgx/v5/pgxpool"
)

// TagRepository handles all SQL queries for the tags and post_tags tables.
type TagRepository struct {
	pool *pgxpool.Pool
}

// NewTagRepository creates a TagRepository with the given connection pool.
func NewTagRepository(pool *pgxpool.Pool) *TagRepository {
	return &TagRepository{pool: pool}
}

// ListAll returns every tag, alphabetically — used for the admin editor's
// tag picker (existing tags to choose from) and the public GET /tags list.
func (r *TagRepository) ListAll(ctx context.Context) ([]model.Tag, error) {
	rows, err := r.pool.Query(ctx, `SELECT id, name, slug FROM tags ORDER BY name`)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	var tags []model.Tag
	for rows.Next() {
		var t model.Tag
		if err := rows.Scan(&t.ID, &t.Name, &t.Slug); err != nil {
			return nil, err
		}
		tags = append(tags, t)
	}
	return tags, rows.Err()
}

// ListByPostID returns a post's tags, alphabetically.
func (r *TagRepository) ListByPostID(ctx context.Context, postID string) ([]model.Tag, error) {
	rows, err := r.pool.Query(ctx, `
		SELECT t.id, t.name, t.slug
		FROM tags t
		JOIN post_tags pt ON pt.tag_id = t.id
		WHERE pt.post_id = $1
		ORDER BY t.name
	`, postID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	var tags []model.Tag
	for rows.Next() {
		var t model.Tag
		if err := rows.Scan(&t.ID, &t.Name, &t.Slug); err != nil {
			return nil, err
		}
		tags = append(tags, t)
	}
	return tags, rows.Err()
}

// GetBySlug returns a single tag. Used to resolve GET /posts?tag=<slug> and
// to render the /tags/{slug} page's heading. Returns pgx.ErrNoRows if no
// tag has that slug.
func (r *TagRepository) GetBySlug(ctx context.Context, tagSlug string) (*model.Tag, error) {
	var t model.Tag
	err := r.pool.QueryRow(ctx, `SELECT id, name, slug FROM tags WHERE slug = $1`, tagSlug).
		Scan(&t.ID, &t.Name, &t.Slug)
	if err != nil {
		return nil, err
	}
	return &t, nil
}

// GetOrCreateByNames resolves a list of tag names to Tag rows, creating any
// that don't exist yet. Matching is by slug (so "Moto" and "moto" resolve to
// the same tag); the display name of an already-existing tag is left as-is
// rather than overwritten by a differently-cased resubmission. Blank names
// and names that slugify to nothing are silently skipped rather than
// erroring — the caller (the admin editor's tag input) can send messy input.
func (r *TagRepository) GetOrCreateByNames(ctx context.Context, names []string) ([]model.Tag, error) {
	tags := make([]model.Tag, 0, len(names))
	for _, name := range names {
		name = strings.TrimSpace(name)
		if name == "" {
			continue
		}
		tagSlug := slug.Generate(name)
		if tagSlug == "" {
			continue
		}

		var t model.Tag
		err := r.pool.QueryRow(ctx, `
			INSERT INTO tags (name, slug) VALUES ($1, $2)
			ON CONFLICT (slug) DO UPDATE SET slug = tags.slug
			RETURNING id, name, slug
		`, name, tagSlug).Scan(&t.ID, &t.Name, &t.Slug)
		if err != nil {
			return nil, err
		}
		tags = append(tags, t)
	}
	return tags, nil
}

// SetPostTags replaces a post's full tag set (delete then insert, inside a
// transaction) — same "full replace, not a patch" approach as
// PostRepository.Update. Duplicate ids in tagIDs are harmless, since
// post_tags' primary key silently absorbs them via ON CONFLICT DO NOTHING.
func (r *TagRepository) SetPostTags(ctx context.Context, postID string, tagIDs []string) error {
	tx, err := r.pool.Begin(ctx)
	if err != nil {
		return err
	}
	defer tx.Rollback(ctx)

	if _, err := tx.Exec(ctx, `DELETE FROM post_tags WHERE post_id = $1`, postID); err != nil {
		return err
	}
	for _, tagID := range tagIDs {
		if _, err := tx.Exec(ctx, `
			INSERT INTO post_tags (post_id, tag_id) VALUES ($1, $2)
			ON CONFLICT DO NOTHING
		`, postID, tagID); err != nil {
			return err
		}
	}
	return tx.Commit(ctx)
}
