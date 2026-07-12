import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import PostCard from '@/components/PostCard';
import Pagination from '@/components/Pagination';
import { getPosts, getTagBySlug } from '@/services/postService';
import { getSiteConfig } from '@/lib/siteConfig';

// Public "browse by tag" page — same paginated post list as the homepage,
// filtered to one tag (GET /posts?tag=<slug>). 404s via getTagBySlug when
// the slug doesn't match any tag, rather than silently rendering an empty
// list that looks the same as "this tag just has no posts yet".
export default async function TagPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ page?: string }>;
}) {
  const { slug } = await params;
  const tag = await getTagBySlug(slug);
  if (!tag) notFound();

  const site = getSiteConfig();
  const { page: pageParam } = await searchParams;
  const requestedPage = Number(pageParam);
  const page = Number.isInteger(requestedPage) && requestedPage > 0 ? requestedPage : 1;

  const { posts, totalPages, total } = await getPosts(page, site.postsPerPage, { tagSlug: tag.slug });

  const basePath = `/tags/${tag.slug}`;
  if (total > 0 && page > totalPages) {
    redirect(`${basePath}?page=${totalPages}`);
  }

  return (
    <main className="post-page">
      <div className="post-container">
        <Link href="/" className="back-link">
          &larr; Back to all posts
        </Link>

        <h1 className="post-title tag-page-title">Tagged &ldquo;{tag.name}&rdquo;</h1>

        {posts.length === 0 ? (
          <p className="empty-state">No posts with this tag yet.</p>
        ) : (
          <>
            <div className="home-post-list">
              {posts.map((post) => (
                <PostCard key={post.id} post={post} />
              ))}
            </div>
            <Pagination page={page} totalPages={totalPages} basePath={basePath} />
          </>
        )}
      </div>
    </main>
  );
}
