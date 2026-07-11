package slug

import (
	"regexp"
	"strings"
)

var nonAlnum = regexp.MustCompile(`[^a-z0-9]+`)

// Generate turns a title into a URL-friendly slug, e.g. "Tre Giorni!" -> "tre-giorni".
// The result can still collide with an existing slug — callers must handle that.
func Generate(title string) string {
	s := nonAlnum.ReplaceAllString(strings.ToLower(title), "-")
	return strings.Trim(s, "-")
}
