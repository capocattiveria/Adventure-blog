// One gallery image, with both its id (needed to delete it — see
// postService.deletePostImage) and its ready-to-render URL.
export interface PostImageRef {
  id: string;
  url: string;
}

// One tag a post can carry. slug is what /tags/[slug] and GET /posts?tag=
// filter on; name is what's actually displayed.
export interface TagRef {
  name: string;
  slug: string;
}

// Post is the frontend's shape for a blog post — already normalized by
// postService.fromApi from the backend's snake_case/nullable JSON shape.
// thumbnail is a full, ready-to-render URL (built by prefixing the
// backend's relative image path with the API origin), not a raw path.
export interface Post {
  id: string;
  title: string;
  description: string;
  thumbnail: string;
  images: PostImageRef[];
  tags: TagRef[];
  created_at: string;
  content?: string;
  published: boolean;
}

// One page of the public post list, as returned by GET /posts — pagination
// happens server-side, so the total page count comes from the backend
// rather than being derived from a full fetched array.
export interface PostPage {
  posts: Post[];
  page: number;
  totalPages: number;
  total: number;
}

// CreatePostInput is what the editor form sends to createPost/updatePost.
// publish=false saves a draft; publish=true publishes immediately (or keeps
// an already-published post published — see PostRepository.Update on the backend).
// tags is a flat list of names (not slugs) — the backend resolves each to
// an existing tag or creates a new one (see TagRepository.GetOrCreateByNames).
export interface CreatePostInput {
  title: string;
  description: string;
  content: string;
  publish: boolean;
  tags: string[];
}
