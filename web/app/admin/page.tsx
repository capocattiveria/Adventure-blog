'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { deletePost, ForbiddenError, getAllPosts } from '@/services/postService';
import { decodeToken, getStoredToken } from '@/services/authService';
import { useSiteConfig } from '@/hooks/useSiteConfig';
import { Post } from '@/types/post';
import FormError from '@/components/ui/FormError';

// Landing page after login. Any authenticated user sees their email; only
// admins additionally see the post list + "New post" button, gated by
// whether GET /admin/posts succeeds (see the ForbiddenError handling below)
// rather than by decoding is_admin from the token — the backend is always
// the source of truth for what an account can actually do.
export default function AdminPage() {
  // Starts null (matching the server-rendered HTML, which never has access
  // to localStorage) and is filled in by the effect below — reading the
  // token during the initial useState would make the client's first render
  // disagree with the server's and trigger a hydration mismatch.
  const [email, setEmail] = useState<string | null>(null);
  const [posts, setPosts] = useState<Post[] | null>(null);
  const [isAdmin, setIsAdmin] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const site = useSiteConfig();
  const router = useRouter();

  useEffect(() => {
    const token = getStoredToken();
    if (!token) {
      router.push('/admin/login');
      return;
    }

    setEmail(decodeToken(token)?.email ?? null);

    // /admin/posts 403s for non-admin accounts — that's expected and just
    // hides post management. Any other failure (network, 500, ...) is a
    // real problem and must be shown, not swallowed.
    getAllPosts(token)
      .then((data) => {
        setPosts(data);
        setIsAdmin(true);
      })
      .catch((err) => {
        if (err instanceof ForbiddenError) {
          setIsAdmin(false);
        } else {
          setError('Unable to load posts. Please try again later.');
        }
      });
  }, [router]);

  function handleLogout() {
    localStorage.removeItem('token');
    router.push('/admin/login');
  }

  async function handleDelete(id: string, title: string) {
    if (!window.confirm(`Delete "${title}"? This also removes its images and cannot be undone.`)) {
      return;
    }

    const token = localStorage.getItem('token');
    if (!token) {
      router.push('/admin/login');
      return;
    }

    setError(null);
    setDeletingId(id);
    try {
      await deletePost(id, token);
      setPosts((prev) => prev?.filter((p) => p.id !== id) ?? null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to delete post.');
    } finally {
      setDeletingId(null);
    }
  }

  return (
    <main className="dashboard">
      <div className="dashboard-inner">
        <div className="dashboard-header">
          <Link href="/" className="dashboard-title">
            {site.logo && (
              // eslint-disable-next-line @next/next/no-img-element -- small, rarely-changing static asset from config
              <img src={site.logo} alt="" className="dashboard-logo" />
            )}
            {site.name}
          </Link>
          <button onClick={handleLogout} className="logout-button">
            Log out
          </button>
        </div>
        <p className="welcome-text">Welcome, <strong>{email}</strong></p>

        <FormError message={error} />

        {isAdmin && (
          <>
            <Link href="/admin/new" className="button">New post</Link>

            <div className="post-list">
              {posts?.length === 0 && <p className="empty-state">No posts yet.</p>}
              {posts?.map((post) => (
                <div className="post-list-item" key={post.id}>
                  <span
                    className={
                      post.published ? 'post-status post-status-published' : 'post-status post-status-draft'
                    }
                  >
                    {post.published ? 'Published' : 'Draft'}
                  </span>
                  {post.published ? (
                    <Link href={`/posts/${post.id}`} className="post-list-title">
                      {post.title}
                    </Link>
                  ) : (
                    <Link href={`/admin/edit/${post.id}`} className="post-list-title">
                      {post.title}
                    </Link>
                  )}
                  <Link href={`/admin/edit/${post.id}`} className="post-list-edit">
                    Edit
                  </Link>
                  <button
                    type="button"
                    className="post-list-delete"
                    onClick={() => handleDelete(post.id, post.title)}
                    disabled={deletingId === post.id}
                  >
                    {deletingId === post.id ? 'Deleting...' : 'Delete'}
                  </button>
                </div>
              ))}
            </div>
          </>
        )}
      </div>
    </main>
  );
}
