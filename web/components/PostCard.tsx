import Image from 'next/image';
import Link from 'next/link';
import { Post } from '@/types/post';

function formatDate(dateStr: string): string {
  return new Date(dateStr).toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  });
}

// One row in the homepage's single-column post list. Shows a small
// thumbnail only when the post has at least one image.
export default function PostCard({ post }: { post: Post }) {
  return (
    <Link href={`/posts/${post.id}`} className="post-row">
      <div className="post-row-body">
        <h2 className="post-row-title">{post.title}</h2>
        <p className="post-row-description">{post.description}</p>
        <time className="post-row-date" dateTime={post.created_at}>
          {formatDate(post.created_at)}
        </time>
      </div>
      {post.thumbnail && (
        <div className="post-row-thumb">
          <Image src={post.thumbnail} alt="" fill sizes="6rem" />
        </div>
      )}
    </Link>
  );
}
