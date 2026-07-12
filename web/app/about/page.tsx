import Link from 'next/link';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { getAboutContent } from '@/lib/about';

// Static About page — content lives in app/content/about.md rather than
// hardcoded JSX, so it can be edited without touching code.
export default function AboutPage() {
  const content = getAboutContent();

  return (
    <main className="post-page">
      <div className="post-container">
        <Link href="/" className="back-link">
          &larr; Back to all posts
        </Link>

        <div className="markdown-body">
          <ReactMarkdown remarkPlugins={[remarkGfm]}>{content}</ReactMarkdown>
        </div>
      </div>
    </main>
  );
}
