import Link from 'next/link';
import PostCard from '@/components/PostCard';
import AuthNav from '@/components/AuthNav';
import { getPosts } from '@/services/postService';

export default async function HomePage() {
  const posts = await getPosts();

  return (
    <main className="page">
      <header className="site-header">
        <div className="site-header-inner">
          <h1 className="site-title-wrap"><Link href="/" className="site-title">Adventure Blog</Link></h1>
          <nav className="nav">
            <AuthNav />
          </nav>
        </div>
      </header>

      <section className="posts-section">
        {posts.length === 0 ? (
          <p className="empty-state">No posts yet.</p>
        ) : (
          <div className="card-grid">
            {posts.map((post) => (
              <PostCard key={post.id} post={post} />
            ))}
          </div>
        )}
      </section>
    </main>
  );
}
