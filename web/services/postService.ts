import { CreatePostInput, Post, PostImageRef, PostPage, TagRef } from '@/types/post';

const BASE_URL = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:8080';

// Thrown by getAllPosts when the account isn't in ADMIN_EMAILS — distinct
// from network/server errors, so callers can tell "not admin" apart from
// "something actually broke".
export class ForbiddenError extends Error {}

interface ApiPostImage {
  id: string;
  path: string;
  position: number;
}

interface ApiTag {
  id: string;
  name: string;
  slug: string;
}

// The backend uses different field names/nullability than the frontend Post type.
interface ApiPost {
  id: string;
  title: string;
  description: string | null;
  content?: string;
  thumbnail_url: string | null;
  images?: ApiPostImage[];
  tags?: ApiTag[];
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
  const images: PostImageRef[] = (post.images ?? []).map((img) => ({
    id: img.id,
    url: `${BASE_URL}/uploads/${img.path}`,
  }));

  const tags: TagRef[] = (post.tags ?? []).map((t) => ({ name: t.name, slug: t.slug }));

  return {
    id: post.id,
    title: post.title,
    description: post.description ?? '',
    thumbnail: images[0]?.url ?? post.thumbnail_url ?? '',
    images,
    tags,
    created_at: post.created_at,
    content: post.content,
    published: post.published_at !== null,
  };
}

interface ApiPostPage {
  posts: ApiPost[];
  page: number;
  total_pages: number;
  total: number;
}

export interface PostFilters {
  tagSlug?: string;
  year?: number;
  month?: number;
}

// getPosts fetches one page of published posts for the public homepage (or,
// with tagSlug, the /tags/[slug] page) — pagination and filtering both
// happen on the backend, not by fetching everything and slicing client-side.
// tagSlug/year/month combine with AND on the backend (see
// PostRepository.ListPublishedPage) — passing more than one narrows the
// result further, it doesn't broaden it.
// cache: 'no-store' means this always hits the backend fresh, never a
// cached response — new/edited posts show up immediately.
export async function getPosts(page: number, limit: number, filters: PostFilters = {}): Promise<PostPage> {
  const params = new URLSearchParams({ page: String(page), limit: String(limit) });
  if (filters.tagSlug) params.set('tag', filters.tagSlug);
  if (filters.year) params.set('year', String(filters.year));
  if (filters.month) params.set('month', String(filters.month));

  const res = await fetch(`${BASE_URL}/posts?${params}`, { cache: 'no-store' });
  if (!res.ok) throw new Error('Error loading posts');
  const data: ApiPostPage = await res.json();
  return {
    posts: data.posts.map(fromApi),
    page: data.page,
    totalPages: data.total_pages,
    total: data.total,
  };
}

// getPostYears fetches every calendar year with at least one published post,
// newest first — used by the homepage filter's year dropdown.
export async function getPostYears(): Promise<number[]> {
  const res = await fetch(`${BASE_URL}/posts/years`, { cache: 'no-store' });
  if (!res.ok) throw new Error('Error loading years');
  return res.json();
}

// getTags fetches every tag, alphabetically — used by the admin editor's
// tag picker (existing tags to suggest).
export async function getTags(): Promise<TagRef[]> {
  const res = await fetch(`${BASE_URL}/tags`, { cache: 'no-store' });
  if (!res.ok) throw new Error('Error loading tags');
  const tags: ApiTag[] = await res.json();
  return tags.map((t) => ({ name: t.name, slug: t.slug }));
}

// getTagBySlug resolves a single tag by slug — used by the /tags/[slug]
// page to render its name and to tell "no posts yet" apart from "this tag
// doesn't exist" (null).
export async function getTagBySlug(tagSlug: string): Promise<TagRef | null> {
  const res = await fetch(`${BASE_URL}/tags/${encodeURIComponent(tagSlug)}`, { cache: 'no-store' });
  if (res.status === 404) return null;
  if (!res.ok) throw new Error('Error loading tag');
  const tag: ApiTag = await res.json();
  return { name: tag.name, slug: tag.slug };
}

// token is optional: with it, a logged-in user can also load a draft
// (the backend's OptionalAuth allows any authenticated account, not just admins).
export async function getPost(id: string, token?: string): Promise<Post | null> {
  const res = await fetch(`${BASE_URL}/posts/${id}`, {
    cache: 'no-store',
    headers: token ? { Authorization: `Bearer ${token}` } : undefined,
  });
  if (res.status === 404) return null;
  if (!res.ok) throw new Error('Error loading post');
  return fromApi(await res.json());
}

// getAllPosts fetches every post (drafts included) for the admin dashboard.
// Throws ForbiddenError specifically on 403 so the dashboard can tell
// "not an admin" apart from a real failure — see app/admin/page.tsx.
export async function getAllPosts(token: string): Promise<Post[]> {
  const res = await fetch(`${BASE_URL}/admin/posts`, {
    cache: 'no-store',
    headers: { Authorization: `Bearer ${token}` },
  });
  if (res.status === 403) throw new ForbiddenError('You do not have admin permissions');
  if (!res.ok) throw new Error('Error loading posts');
  const posts: ApiPost[] = await res.json();
  return posts.map(fromApi);
}

// createPost creates a new post as the authenticated (admin) user. Images
// are uploaded separately afterwards via uploadPostImage, once the post
// (and its id) exists.
export async function createPost(input: CreatePostInput, token: string): Promise<Post> {
  const res = await fetch(`${BASE_URL}/posts`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(input),
  });
  if (!res.ok) throw new Error(await readError(res, 'Error creating post'));
  return fromApi(await res.json());
}

// getPostForEdit loads a single post (any state) for the admin edit form —
// unlike getPost, this always requires a token and always hits the
// admin-only endpoint, so it works for drafts too.
export async function getPostForEdit(id: string, token: string): Promise<Post | null> {
  const res = await fetch(`${BASE_URL}/admin/posts/${id}`, {
    cache: 'no-store',
    headers: { Authorization: `Bearer ${token}` },
  });
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(await readError(res, 'Error loading post'));
  return fromApi(await res.json());
}

// updatePost overwrites a post's editable fields (full replace, not a
// partial patch — see PostRepository.Update on the backend).
export async function updatePost(id: string, input: CreatePostInput, token: string): Promise<Post> {
  const res = await fetch(`${BASE_URL}/admin/posts/${id}`, {
    method: 'PUT',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(input),
  });
  if (!res.ok) throw new Error(await readError(res, 'Error saving post'));
  return fromApi(await res.json());
}

// deletePost permanently removes a post (draft or published) and its
// gallery images, both the DB rows and the files on disk — see
// PostHandler.Delete on the backend. Not reversible.
export async function deletePost(id: string, token: string): Promise<void> {
  const res = await fetch(`${BASE_URL}/admin/posts/${id}`, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok) throw new Error(await readError(res, 'Error deleting post'));
}

// uploadPostImage attaches one image to an existing post and returns its id
// + public URL. The editor (see PostEditorForm) calls this the moment a
// file is picked — position continues the gallery's existing order, the
// returned URL is inserted into the post content at the cursor, and the id
// is kept around so the image can be removed again via deletePostImage.
export async function uploadPostImage(
  postId: string,
  file: File,
  position: number,
  token: string,
): Promise<PostImageRef> {
  const form = new FormData();
  form.append('image', file);
  form.append('position', String(position));
  // no Content-Type header here — the browser sets multipart/form-data
  // with the correct boundary automatically when the body is a FormData

  const res = await fetch(`${BASE_URL}/posts/${postId}/images`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}` },
    body: form,
  });
  if (!res.ok) throw new Error(await readError(res, 'Error uploading an image'));
  const data: { id: string; path: string } = await res.json();
  return { id: data.id, url: `${BASE_URL}/uploads/${data.path}` };
}

// deletePostImage removes a single gallery image (DB row + file on disk)
// without touching the rest of the post — see PostHandler.DeleteImage.
export async function deletePostImage(postId: string, imageId: string, token: string): Promise<void> {
  const res = await fetch(`${BASE_URL}/admin/posts/${postId}/images/${imageId}`, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok) throw new Error(await readError(res, 'Error removing image'));
}
