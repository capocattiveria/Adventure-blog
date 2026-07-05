import { notFound } from 'next/navigation';
import Link from 'next/link';
import { getPost } from '@/services/postService';
import PostGallery from '@/components/PostGallery';

export default async function PostPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const post = await getPost(id);

  if (!post) {
    notFound();
  }

  return (
    <main className="post-page">
      <div className="post-container">
        <Link href="/" className="back-link">
          &larr; Back to all posts
        </Link>

        <PostGallery images={post.images} alt={post.title} />

        <h1 className="post-title">{post.title}</h1>
        <p className="post-date">
          {new Date(post.created_at).toLocaleDateString()}
        </p>

        <p className="post-content">{post.content}</p>
      </div>
    </main>
  );
}
