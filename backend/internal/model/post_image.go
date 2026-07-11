package model

import "time"

// PostImage is one gallery image attached to a Post.
//
// Path is relative to UPLOADS_DIR (e.g. "2026/07/abc123.jpg"), never an
// absolute filesystem path — see PostHandler.saveImageFile for how it's
// generated and internal/server.New for how it's served back over HTTP
// under /uploads/*.
//
// Position controls display order within the gallery (ascending); it's set
// by the uploader (the frontend passes the array index) rather than derived
// automatically.
type PostImage struct {
	ID        string    `json:"id"`
	PostID    string    `json:"post_id"`
	Path      string    `json:"path"`
	Position  int       `json:"position"`
	CreatedAt time.Time `json:"created_at"`
}
