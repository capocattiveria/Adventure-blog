package model

import "time"

// Post is a blog post, published or draft.
//
// PublishedAt is the source of truth for publication state: nil means the
// post is a draft (only visible to the author/admin), non-nil means it's
// live on the public site. There is no separate "status" field.
//
// Content is tagged omitempty because list endpoints (ListPublishedPage, ListAll)
// deliberately leave it unset — post bodies can be large and aren't needed
// until a single post is opened.
//
// Images and Tags are populated by handlers that also fetch the post's
// gallery/tags (via ImageStore/TagStore); repository methods never set them
// themselves.
type Post struct {
	ID           string      `json:"id"`
	AuthorID     string      `json:"author_id"`
	Title        string      `json:"title"`
	Slug         string      `json:"slug"`
	Description  *string     `json:"description"`
	Content      string      `json:"content,omitempty"`
	ThumbnailURL *string     `json:"thumbnail_url"`
	PublishedAt  *time.Time  `json:"published_at"`
	CreatedAt    time.Time   `json:"created_at"`
	UpdatedAt    time.Time   `json:"updated_at"`
	Images       []PostImage `json:"images,omitempty"`
	Tags         []Tag       `json:"tags,omitempty"`
}
