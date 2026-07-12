package model

// Tag is a label posts can be grouped by, e.g. "moto", "giappone". Slug is
// the URL-friendly form used in GET /posts?tag=<slug> and the /tags/{slug}
// route — generated from Name the same way post slugs are (see internal/slug).
type Tag struct {
	ID   string `json:"id"`
	Name string `json:"name"`
	Slug string `json:"slug"`
}
