import Link from 'next/link';
import { getTags } from '@/services/postService';

// Index of every tag in use, each linking to /tags/[slug]. Reachable from
// the homepage nav ("Tags") as the entry point into browsing by tag, for
// visitors who haven't yet landed on a post carrying the tag they want.
export default async function TagsIndexPage() {
  const tags = await getTags();

  return (
    <main className="post-page">
      <div className="post-container">
        <Link href="/" className="back-link">
          &larr; Back to all posts
        </Link>

        <h1 className="post-title tag-page-title">All tags</h1>

        {tags.length === 0 ? (
          <p className="empty-state">No tags yet.</p>
        ) : (
          <div className="tag-list">
            {tags.map((tag) => (
              <Link key={tag.slug} href={`/tags/${tag.slug}`} className="tag-list-chip">
                {tag.name}
              </Link>
            ))}
          </div>
        )}
      </div>
    </main>
  );
}
