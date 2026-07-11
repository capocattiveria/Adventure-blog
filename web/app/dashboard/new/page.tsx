'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import PostEditorForm from '@/components/PostEditorForm';
import { createPost, uploadPostImage } from '@/services/postService';
import { CreatePostInput } from '@/types/post';

export default function NewPostPage() {
  const router = useRouter();

  useEffect(() => {
    if (!localStorage.getItem('token')) {
      router.push('/login');
    }
  }, [router]);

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
          &larr; Torna alla dashboard
        </Link>

        <h1 className="form-title">Nuovo post</h1>

        <PostEditorForm
          submitLabel="Crea post"
          submittingLabel="Salvataggio..."
          onSubmit={handleSubmit}
        />
      </div>
    </main>
  );
}
