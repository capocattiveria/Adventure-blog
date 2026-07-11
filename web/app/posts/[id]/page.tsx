import { getPost } from '@/services/postService';
import PostBody from '@/components/PostBody';
import PostFallback from '@/components/PostFallback';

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
