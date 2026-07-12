import Link from 'next/link';
import { redirect } from 'next/navigation';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import PostCard from '@/components/PostCard';
import Pagination from '@/components/Pagination';
import PostFilterPopup from '@/components/PostFilterPopup';
import SocialLinks from '@/components/SocialLinks';
import { getPosts, getPostYears, getTags } from '@/services/postService';
import { getSiteConfig } from '@/lib/siteConfig';
import { getIntroContent } from '@/lib/intro';

// Public homepage — lists one page of published posts, paginated on the
// backend (LIMIT/OFFSET — see PostRepository.ListPublishedPage) rather than
// fetching everything and slicing client-side. Server Component, so this
// runs on every request (getPosts uses cache: 'no-store') and its output is
// what search engines/anonymous visitors see. No sign-in entry point here —
// admin access only happens via the unlinked /admin/login route.
export default async function HomePage({
  searchParams,
}: {
  searchParams: Promise<{ page?: string; year?: string; month?: string; tag?: string }>;
}) {
  const site = getSiteConfig();
  const { page: pageParam, year: yearParam, month: monthParam, tag: tagParam } = await searchParams;
  const requestedPage = Number(pageParam);
  const page = Number.isInteger(requestedPage) && requestedPage > 0 ? requestedPage : 1;
  const year = Number.isInteger(Number(yearParam)) && Number(yearParam) > 0 ? Number(yearParam) : undefined;
  const month = Number.isInteger(Number(monthParam)) && Number(monthParam) >= 1 && Number(monthParam) <= 12
    ? Number(monthParam)
    : undefined;
  const tagSlug = tagParam || undefined;

  // year/month/tag combine with AND (see PostRepository.ListPublishedPage) —
  // this is one filter narrowing the same list, not three separate views.
  const filters = { tagSlug, year, month };
  const intro = getIntroContent();
  const [{ posts, totalPages, total }, years, tags] = await Promise.all([
    getPosts(page, site.postsPerPage, filters),
    getPostYears(),
    getTags(),
  ]);

  const extraParams: Record<string, string> = {};
  if (tagSlug) extraParams.tag = tagSlug;
  if (year) extraParams.year = String(year);
  if (month) extraParams.month = String(month);

  // A stale bookmark or hand-edited URL can point past the last page —
  // bounce to the last valid one instead of rendering an empty page that
  // looks like "no posts exist". Filters are carried over so correcting the
  // page doesn't silently drop them.
  if (total > 0 && page > totalPages) {
    const params = new URLSearchParams(extraParams);
    if (totalPages > 1) params.set('page', String(totalPages));
    const qs = params.toString();
    redirect(qs ? `/?${qs}` : '/');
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
        {intro && (
          <div className="home-intro markdown-body">
            <ReactMarkdown remarkPlugins={[remarkGfm]}>{intro}</ReactMarkdown>
          </div>
        )}

        <SocialLinks socials={site.socials} />

        <PostFilterPopup years={years} tags={tags} initialYear={year} initialMonth={month} initialTag={tagSlug} />

        {posts.length === 0 ? (
          <p className="empty-state">
            {Object.keys(extraParams).length > 0 ? 'No posts match this filter.' : 'No posts yet.'}
          </p>
        ) : (
          <>
            <div className="home-post-list">
              {posts.map((post) => (
                <PostCard key={post.id} post={post} />
              ))}
            </div>
            <Pagination page={page} totalPages={totalPages} extraParams={extraParams} />
          </>
        )}
      </section>
    </main>
  );
}
