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

export interface CreatePostInput {
  title: string;
  description: string;
  content: string;
  publish: boolean;
}
