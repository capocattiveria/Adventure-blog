import Link from 'next/link';
import { TagRef } from '@/types/post';

// Clickable tag chips, each linking to /tags/[slug] — the public browse-by-tag
// page. Renders nothing for a post with no tags.
export default function TagList({ tags }: { tags: TagRef[] }) {
  if (tags.length === 0) return null;

  return (
    <div className="tag-list">
      {tags.map((tag) => (
        <Link key={tag.slug} href={`/tags/${tag.slug}`} className="tag-list-chip">
          {tag.name}
        </Link>
      ))}
    </div>
  );
}
