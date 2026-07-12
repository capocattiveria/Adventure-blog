import Link from 'next/link';
import { redirect } from 'next/navigation';
import PostCard from '@/components/PostCard';
import Pagination from '@/components/Pagination';
import { getPosts } from '@/services/postService';
import { getSiteConfig } from '@/lib/siteConfig';

// Public homepage — lists one page of published posts, paginated on the
// backend (LIMIT/OFFSET — see PostRepository.ListPublishedPage) rather than
// fetching everything and slicing client-side. Server Component, so this
// runs on every request (getPosts uses cache: 'no-store') and its output is
// what search engines/anonymous visitors see. No sign-in entry point here —
// admin access only happens via the unlinked /admin/login route.
export default async function HomePage({
  searchParams,
}: {
  searchParams: Promise<{ page?: string }>;
}) {
  const site = getSiteConfig();
  const { page: pageParam } = await searchParams;
  const requestedPage = Number(pageParam);
  const page = Number.isInteger(requestedPage) && requestedPage > 0 ? requestedPage : 1;

  const { posts, totalPages, total } = await getPosts(page, site.postsPerPage);

  // A stale bookmark or hand-edited URL can point past the last page —
  // bounce to the last valid one instead of rendering an empty page that
  // looks like "no posts exist".
  if (total > 0 && page > totalPages) {
    redirect(`/?page=${totalPages}`);
  }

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
            <Link href="/tags" className="nav-link">Tags</Link>
            <Link href="/about" className="nav-link">About</Link>
          </nav>
        </div>
      </header>

      <section className="posts-section">
        {posts.length === 0 ? (
          <p className="empty-state">No posts yet.</p>
        ) : (
          <>
            <div className="home-post-list">
              {posts.map((post) => (
                <PostCard key={post.id} post={post} />
              ))}
            </div>
            <Pagination page={page} totalPages={totalPages} />
          </>
        )}
      </section>
    </main>
  );
}
