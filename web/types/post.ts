// Post is the frontend's shape for a blog post — already normalized by
// postService.fromApi from the backend's snake_case/nullable JSON shape.
// thumbnail and images are full, ready-to-render URLs (built by prefixing
// the backend's relative image paths with the API origin), not raw paths.
export interface Post {
  id: string;
  title: string;
  description: string;
  thumbnail: string;
  images: string[];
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
