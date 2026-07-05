import { Post } from '@/types/post';

const BASE_URL = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:8080';

interface ApiPostImage {
  path: string;
  position: number;
}

// The backend uses different field names/nullability than the frontend Post type.
interface ApiPost {
  id: string;
  title: string;
  description: string | null;
  content?: string;
  thumbnail_url: string | null;
  images?: ApiPostImage[];
  created_at: string;
}

function fromApi(post: ApiPost): Post {
  // images come pre-sorted by position from the backend
  const images = (post.images ?? []).map((img) => `${BASE_URL}/uploads/${img.path}`);

  return {
    id: post.id,
    title: post.title,
    description: post.description ?? '',
    thumbnail: images[0] ?? post.thumbnail_url ?? '',
    images,
    created_at: post.created_at,
    content: post.content,
  };
}

export async function getPosts(): Promise<Post[]> {
  const res = await fetch(`${BASE_URL}/posts`, { cache: 'no-store' });
  if (!res.ok) throw new Error('Errore nel caricamento dei post');
  const posts: ApiPost[] = await res.json();
  return posts.map(fromApi);
}

export async function getPost(id: string): Promise<Post | null> {
  const res = await fetch(`${BASE_URL}/posts/${id}`, { cache: 'no-store' });
  if (res.status === 404) return null;
  if (!res.ok) throw new Error('Errore nel caricamento del post');
  return fromApi(await res.json());
}
