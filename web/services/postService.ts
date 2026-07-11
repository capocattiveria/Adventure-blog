import { CreatePostInput, Post } from '@/types/post';

const BASE_URL = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:8080';

// Thrown by getAllPosts when the account isn't in ADMIN_EMAILS — distinct
// from network/server errors, so callers can tell "not admin" apart from
// "something actually broke".
export class ForbiddenError extends Error {}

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
  published_at: string | null;
  created_at: string;
}

// Reads the backend's plain-text error body (via http.Error) so failures
// surface something actionable instead of a generic message.
async function readError(res: Response, fallback: string): Promise<string> {
  const text = (await res.text()).trim();
  return text || fallback;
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
    published: post.published_at !== null,
  };
}

export async function getPosts(): Promise<Post[]> {
  const res = await fetch(`${BASE_URL}/posts`, { cache: 'no-store' });
  if (!res.ok) throw new Error('Errore nel caricamento dei post');
  const posts: ApiPost[] = await res.json();
  return posts.map(fromApi);
}

// token is optional: with it, a logged-in user can also load a draft
// (the backend's OptionalAuth allows any authenticated account, not just admins).
export async function getPost(id: string, token?: string): Promise<Post | null> {
  const res = await fetch(`${BASE_URL}/posts/${id}`, {
    cache: 'no-store',
    headers: token ? { Authorization: `Bearer ${token}` } : undefined,
  });
  if (res.status === 404) return null;
  if (!res.ok) throw new Error('Errore nel caricamento del post');
  return fromApi(await res.json());
}

export async function getAllPosts(token: string): Promise<Post[]> {
  const res = await fetch(`${BASE_URL}/admin/posts`, {
    cache: 'no-store',
    headers: { Authorization: `Bearer ${token}` },
  });
  if (res.status === 403) throw new ForbiddenError('Non hai i permessi di amministratore');
  if (!res.ok) throw new Error('Errore nel caricamento dei post');
  const posts: ApiPost[] = await res.json();
  return posts.map(fromApi);
}

export async function createPost(input: CreatePostInput, token: string): Promise<Post> {
  const res = await fetch(`${BASE_URL}/posts`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(input),
  });
  if (!res.ok) throw new Error(await readError(res, 'Errore nella creazione del post'));
  return fromApi(await res.json());
}

export async function getPostForEdit(id: string, token: string): Promise<Post | null> {
  const res = await fetch(`${BASE_URL}/admin/posts/${id}`, {
    cache: 'no-store',
    headers: { Authorization: `Bearer ${token}` },
  });
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(await readError(res, 'Errore nel caricamento del post'));
  return fromApi(await res.json());
}

export async function updatePost(id: string, input: CreatePostInput, token: string): Promise<Post> {
  const res = await fetch(`${BASE_URL}/admin/posts/${id}`, {
    method: 'PUT',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(input),
  });
  if (!res.ok) throw new Error(await readError(res, 'Errore nel salvataggio del post'));
  return fromApi(await res.json());
}

export async function uploadPostImage(
  postId: string,
  file: File,
  position: number,
  token: string,
): Promise<void> {
  const form = new FormData();
  form.append('image', file);
  form.append('position', String(position));

  const res = await fetch(`${BASE_URL}/posts/${postId}/images`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}` },
    body: form,
  });
  if (!res.ok) throw new Error(await readError(res, "Errore nel caricamento di un'immagine"));
}
