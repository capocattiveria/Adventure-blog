CREATE TABLE post_images (
    id         UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
    post_id    UUID        NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
    -- path relative to the uploads storage root, e.g. "2026/07/abc123.jpg"
    -- never an absolute filesystem path, so the storage root can move without a data migration
    path       TEXT        NOT NULL,
    position   INT         NOT NULL DEFAULT 0,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- speeds up fetching a post's gallery in display order
CREATE INDEX post_images_post_id_idx ON post_images (post_id, position);
