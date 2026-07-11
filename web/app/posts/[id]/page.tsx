import { getPost } from '@/services/postService';
import PostBody from '@/components/PostBody';
import PostFallback from '@/components/PostFallback';

// Single post page. Server-rendered for the common case (published, anonymous
// visitor) — good for SEO. When getPost finds nothing here (draft, or the
// post simply doesn't exist), PostFallback takes over client-side to retry
// with the visitor's token, since only the browser knows if they're logged in.
export default async function PostPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const post = await getPost(id);

  return (
    <main className="post-page">
      <div className="post-container">
        {post ? <PostBody post={post} /> : <PostFallback id={id} />}
      </div>
    </main>
  );
}
