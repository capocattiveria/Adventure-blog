// One gallery image, with both its id (needed to delete it — see
// postService.deletePostImage) and its ready-to-render URL.
export interface PostImageRef {
  id: string;
  url: string;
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
  created_at: string;
  content?: string;
  published: boolean;
}

// CreatePostInput is what the editor form sends to createPost/updatePost.
// publish=false saves a draft; publish=true publishes immediately (or keeps
// an already-published post published — see PostRepository.Update on the backend).
export interface CreatePostInput {
  title: string;
  description: string;
  content: string;
  publish: boolean;
}
