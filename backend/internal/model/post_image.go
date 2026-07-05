package model

import "time"

type PostImage struct {
	ID        string    `json:"id"`
	PostID    string    `json:"post_id"`
	Path      string    `json:"path"`
	Position  int       `json:"position"`
	CreatedAt time.Time `json:"created_at"`
}
