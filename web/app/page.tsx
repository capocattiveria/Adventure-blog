import Link from 'next/link';
import PostCard from '@/components/PostCard';
import { getPosts } from '@/services/postService';
import { getSiteConfig } from '@/lib/siteConfig';

// Public homepage — lists every published post. Server Component, so this
// runs on every request (getPosts uses cache: 'no-store') and its output is
// what search engines/anonymous visitors see. No sign-in entry point here —
// admin access only happens via the unlinked /admin/login route.
export default async function HomePage() {
  const posts = await getPosts();
  const site = getSiteConfig();

  return (
    <main className="page">
      <header className="site-header">
        <div className="site-header-inner">
          <h1 className="site-title-wrap">
            <Link href="/" className="site-title">
              {site.logo && (
                // eslint-disable-next-line @next/next/no-img-element -- small, rarely-changing static asset from config, not worth next/image ceremony
                <img src={site.logo} alt="" className="site-logo" />
              )}
              {site.name}
            </Link>
          </h1>
          <nav className="nav">
            <Link href="/about" className="nav-link">About</Link>
          </nav>
        </div>
      </header>

      <section className="posts-section">
        {posts.length === 0 ? (
          <p className="empty-state">No posts yet.</p>
        ) : (
          <div className="home-post-list">
            {posts.map((post) => (
              <PostCard key={post.id} post={post} />
            ))}
          </div>
        )}
      </section>
    </main>
  );
}
