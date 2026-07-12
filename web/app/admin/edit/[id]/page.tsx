'use client';

import { useEffect, useState } from 'react';
import { useRouter, useParams } from 'next/navigation';
import Link from 'next/link';
import PostEditorForm from '@/components/PostEditorForm';
import FormError from '@/components/ui/FormError';
import { deletePost, getPostForEdit, updatePost } from '@/services/postService';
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
      router.push('/admin/login');
      return;
    }

    getPostForEdit(params.id, token)
      .then(setPost)
      .catch((err) => setLoadError(err instanceof Error ? err.message : 'Unexpected error'))
      .finally(() => setLoading(false));
  }, [params.id, router]);

  async function handleSubmit(input: CreatePostInput) {
    const token = localStorage.getItem('token');
    if (!token || !post) {
      router.push('/admin/login');
      return;
    }

    await updatePost(post.id, input, token);
    router.push('/admin');
  }

  async function handleDelete() {
    if (!post) return;
    if (!window.confirm(`Delete "${post.title}"? This also removes its images and cannot be undone.`)) {
      return;
    }

    const token = localStorage.getItem('token');
    if (!token) {
      router.push('/admin/login');
      return;
    }

    setDeleting(true);
    try {
      await deletePost(post.id, token);
      router.push('/admin');
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Unable to delete post.');
      setDeleting(false);
    }
  }

  return (
    <main className="editor-page">
      <div className="editor-container">
        <Link href="/admin" className="back-link">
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
            postId={post.id}
            initialTitle={post.title}
            initialDescription={post.description}
            initialContent={post.content ?? ''}
            initialPublish={post.published}
            initialImages={post.images}
            initialTags={post.tags.map((t) => t.name)}
            submitLabel="Save changes"
            submittingLabel="Saving..."
            onSubmit={handleSubmit}
          />
        )}
      </div>
    </main>
  );
}
