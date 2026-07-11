// Package slug turns post titles into URL-friendly identifiers.
package slug

import (
	"regexp"
	"strings"
)

// nonAlnum matches one or more consecutive characters that aren't lowercase
// letters or digits, so runs of spaces/punctuation collapse into a single "-".
var nonAlnum = regexp.MustCompile(`[^a-z0-9]+`)

// Generate turns a title into a URL-friendly slug, e.g. "Tre Giorni!" -> "tre-giorni".
// The result can still collide with an existing slug — callers must handle that.
func Generate(title string) string {
	s := nonAlnum.ReplaceAllString(strings.ToLower(title), "-")
	return strings.Trim(s, "-")
}
