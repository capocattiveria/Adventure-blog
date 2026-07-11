import Link from 'next/link';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import PostGallery from '@/components/PostGallery';
import PostAdminActions from '@/components/PostAdminActions';
import { Post } from '@/types/post';

export default function PostBody({ post }: { post: Post }) {
  return (
    <>
      <Link href="/" className="back-link">
        &larr; Back to all posts
      </Link>

      <PostGallery images={post.images} alt={post.title} />

      <div className="post-header">
        <h1 className="post-title">{post.title}</h1>
        <PostAdminActions postId={post.id} />
      </div>

      <p className="post-date">{new Date(post.created_at).toLocaleDateString()}</p>

      {!post.published && <p className="draft-banner">Bozza — non ancora pubblicata</p>}

      <div className="markdown-body">
        <ReactMarkdown remarkPlugins={[remarkGfm]}>{post.content}</ReactMarkdown>
      </div>
    </>
  );
}
