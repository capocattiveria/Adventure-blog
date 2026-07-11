import Image from 'next/image';
import Link from 'next/link';
import { Post } from '@/types/post';

// One post preview tile in the homepage grid. Falls back to a placeholder
// icon when the post has no images (post.thumbnail is '' — see
// postService.fromApi, which derives it from the first gallery image).
export default function PostCard({ post }: { post: Post }) {
  return (
    <Link href={`/posts/${post.id}`} className="card">
      <div className="card-thumb">
        {post.thumbnail ? (
          <Image
            src={post.thumbnail}
            alt={post.title}
            fill
            sizes="(min-width: 1024px) 33vw, (min-width: 640px) 50vw, 100vw"
          />
        ) : (
          <div className="card-thumb-placeholder">
            <svg fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5}
                d="M2.25 15.75l5.159-5.159a2.25 2.25 0 013.182 0l5.159 5.159m-1.5-1.5l1.409-1.409a2.25 2.25 0 013.182 0l2.909 2.909M3.75 21h16.5M4.5 3h15A1.5 1.5 0 0121 4.5v15a1.5 1.5 0 01-1.5 1.5h-15A1.5 1.5 0 013 19.5v-15A1.5 1.5 0 014.5 3z" />
            </svg>
          </div>
        )}
      </div>

      <div className="card-body">
        <h2 className="card-title">{post.title}</h2>
        <p className="card-description">{post.description}</p>
      </div>
    </Link>
  );
}
