'use client';

import { useEffect, useState } from 'react';
import { useRouter, useParams } from 'next/navigation';
import Link from 'next/link';
import PostEditorForm from '@/components/PostEditorForm';
import FormError from '@/components/ui/FormError';
import { deletePost, getPostForEdit, updatePost, uploadPostImage } from '@/services/postService';
import { CreatePostInput, Post } from '@/types/post';

// Admin "edit post" page — loads an existing post (any state, via the
// admin-only getPostForEdit) and pre-fills PostEditorForm with it.
export default function EditPostPage() {
  const router = useRouter();
  const params = useParams<{ id: string }>();
  const [post, setPost] = useState<Post | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    const token = localStorage.getItem('token');
    if (!token) {
      router.push('/login');
      return;
    }

    getPostForEdit(params.id, token)
      .then(setPost)
      .catch((err) => setLoadError(err instanceof Error ? err.message : 'Unexpected error'))
      .finally(() => setLoading(false));
  }, [params.id, router]);

  // Any newly staged images are appended after the post's existing ones —
  // startPosition ensures their `position` continues the existing gallery
  // order instead of colliding with images already at position 0, 1, 2...
  async function handleSubmit(input: CreatePostInput, newImages: File[]) {
    const token = localStorage.getItem('token');
    if (!token || !post) {
      router.push('/login');
      return;
    }

    await updatePost(post.id, input, token);
    const startPosition = post.images.length;
    for (let i = 0; i < newImages.length; i++) {
      await uploadPostImage(post.id, newImages[i], startPosition + i, token);
    }
    router.push('/dashboard');
  }

  async function handleDelete() {
    if (!post) return;
    if (!window.confirm(`Delete "${post.title}"? This also removes its images and cannot be undone.`)) {
      return;
    }

    const token = localStorage.getItem('token');
    if (!token) {
      router.push('/login');
      return;
    }

    setDeleting(true);
    try {
      await deletePost(post.id, token);
      router.push('/dashboard');
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Unable to delete post.');
      setDeleting(false);
    }
  }

  return (
    <main className="editor-page">
      <div className="editor-container">
        <Link href="/dashboard" className="back-link">
          &larr; Back to dashboard
        </Link>

        <div className="editor-page-header">
          <h1 className="form-title">Edit post</h1>
          {post && (
            <button
              type="button"
              className="post-list-delete"
              onClick={handleDelete}
              disabled={deleting}
            >
              {deleting ? 'Deleting...' : 'Delete post'}
            </button>
          )}
        </div>

        <FormError message={loadError} />
        {loading && <p className="empty-state">Loading...</p>}
        {!loading && !post && !loadError && <p className="empty-state">Post not found.</p>}

        {post && (
          <PostEditorForm
            key={post.id}
            initialTitle={post.title}
            initialDescription={post.description}
            initialContent={post.content ?? ''}
            initialPublish={post.published}
            existingImages={post.images}
            submitLabel="Save changes"
            submittingLabel="Saving..."
            onSubmit={handleSubmit}
          />
        )}
      </div>
    </main>
  );
}
