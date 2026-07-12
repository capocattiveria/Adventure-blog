'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import FormError from '@/components/ui/FormError';
import { createPost } from '@/services/postService';

// Admin "create post" entrypoint. Immediately creates an empty draft and
// hands off to the edit flow (same page as an existing post) instead of
// rendering its own form — the editor needs a real post id from the very
// first render so images can upload inline as they're picked, not just at
// the end. Backend allows an empty/untitled Create specifically for this.
export default function NewPostPage() {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const token = localStorage.getItem('token');
    if (!token) {
      router.push('/admin/login');
      return;
    }

    createPost({ title: '', description: '', content: '', publish: false, tags: [] }, token)
      .then((post) => router.replace(`/admin/edit/${post.id}`))
      .catch((err) => setError(err instanceof Error ? err.message : 'Unable to create a new post'));
  }, [router]);

  return (
    <main className="editor-page">
      <div className="editor-container">
        <Link href="/admin" className="back-link">
          &larr; Back to dashboard
        </Link>

        <h1 className="form-title">New post</h1>

        <FormError message={error} />
        {!error && <p className="empty-state">Creating draft...</p>}
      </div>
    </main>
  );
}
