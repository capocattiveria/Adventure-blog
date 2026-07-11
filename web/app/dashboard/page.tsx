'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { ForbiddenError, getAllPosts } from '@/services/postService';
import { decodeToken, getStoredToken } from '@/services/authService';
import { useSiteConfig } from '@/hooks/useSiteConfig';
import { Post } from '@/types/post';
import FormError from '@/components/ui/FormError';

function getEmailFromToken(): string | null {
  const token = getStoredToken();
  return token ? decodeToken(token)?.email ?? null : null;
}

export default function DashboardPage() {
  const [email] = useState(getEmailFromToken);
  const [posts, setPosts] = useState<Post[] | null>(null);
  const [isAdmin, setIsAdmin] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const site = useSiteConfig();
  const router = useRouter();

  useEffect(() => {
    const token = localStorage.getItem('token');
    if (!token) {
      router.push('/login');
      return;
    }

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
          setError('Impossibile caricare i post. Riprova più tardi.');
        }
      });
  }, [router]);

  function handleLogout() {
    localStorage.removeItem('token');
    router.push('/login');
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
            <Link href="/dashboard/new" className="button">Nuovo post</Link>

            <div className="post-list">
              {posts?.length === 0 && <p className="empty-state">Nessun post ancora.</p>}
              {posts?.map((post) => (
                <div className="post-list-item" key={post.id}>
                  <span
                    className={
                      post.published ? 'post-status post-status-published' : 'post-status post-status-draft'
                    }
                  >
                    {post.published ? 'Pubblicato' : 'Bozza'}
                  </span>
                  {post.published ? (
                    <Link href={`/posts/${post.id}`} className="post-list-title">
                      {post.title}
                    </Link>
                  ) : (
                    <Link href={`/dashboard/edit/${post.id}`} className="post-list-title">
                      {post.title}
                    </Link>
                  )}
                  <Link href={`/dashboard/edit/${post.id}`} className="post-list-edit">
                    Modifica
                  </Link>
                </div>
              ))}
            </div>
          </>
        )}
      </div>
    </main>
  );
}
