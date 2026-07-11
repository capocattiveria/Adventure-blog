'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import PostEditorForm from '@/components/PostEditorForm';
import { createPost, uploadPostImage } from '@/services/postService';
import { CreatePostInput } from '@/types/post';

// Admin "create post" page. Backend enforcement is what actually matters
// (POST /posts 403s for non-admins) — this client-side redirect just avoids
// showing the form to someone who isn't even logged in.
export default function NewPostPage() {
  const router = useRouter();

  useEffect(() => {
    if (!localStorage.getItem('token')) {
      router.push('/login');
    }
  }, [router]);

  // Two-step: create the post first to get its id, then upload each staged
  // image against that id in order (position = array index), one request
  // per file — see PostEditorForm for where newImages comes from.
  async function handleSubmit(input: CreatePostInput, newImages: File[]) {
    const token = localStorage.getItem('token');
    if (!token) {
      router.push('/login');
      return;
    }

    const post = await createPost(input, token);
    for (let i = 0; i < newImages.length; i++) {
      await uploadPostImage(post.id, newImages[i], i, token);
    }
    router.push('/dashboard');
  }

  return (
    <main className="editor-page">
      <div className="editor-container">
        <Link href="/dashboard" className="back-link">
          &larr; Back to dashboard
        </Link>

        <h1 className="form-title">New post</h1>

        <PostEditorForm
          submitLabel="Create post"
          submittingLabel="Saving..."
          onSubmit={handleSubmit}
        />
      </div>
    </main>
  );
}
