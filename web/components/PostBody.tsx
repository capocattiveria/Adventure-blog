import Link from 'next/link';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import rehypeHighlight from 'rehype-highlight';
import rehypeHighlightLines from 'rehype-highlight-code-lines';
import PostGallery from '@/components/PostGallery';
import PostAdminActions from '@/components/PostAdminActions';
import CodeBlock from '@/components/CodeBlock';
import TagList from '@/components/TagList';
import { Post } from '@/types/post';

// Renders a single post's full content — gallery, title, date, and markdown
// body. Shared by app/posts/[id]/page.tsx (the normal server-rendered path
// for published posts) and PostFallback (the client-side path for drafts),
// so both end up looking identical regardless of how the data was fetched.
export default function PostBody({ post }: { post: Post }) {
  return (
    <>
      <Link href="/" className="back-link">
        &larr; Back to all posts
      </Link>

      <div className="post-header">
        <h1 className="post-title">{post.title}</h1>
        <PostAdminActions postId={post.id} />
      </div>

      <p className="post-date">{new Date(post.created_at).toLocaleDateString()}</p>

      <TagList tags={post.tags} />

      {!post.published && <p className="draft-banner">Draft — not published yet</p>}

      <div className="markdown-body">
        <ReactMarkdown
          remarkPlugins={[remarkGfm]}
          rehypePlugins={[rehypeHighlight, [rehypeHighlightLines, { showLineNumbers: true }]]}
          components={{ pre: CodeBlock }}
        >
          {post.content}
        </ReactMarkdown>
      </div>

      <PostGallery images={post.images.map((img) => img.url)} alt={post.title} />
    </>
  );
}
