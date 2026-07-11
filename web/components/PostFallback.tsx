'use client';

import { useEffect, useState } from 'react';
import { notFound } from 'next/navigation';
import { getPost } from '@/services/postService';
import { getStoredToken } from '@/services/authService';
import { Post } from '@/types/post';
import PostBody from '@/components/PostBody';

// Rendered when the server-side (unauthenticated) fetch found nothing — either
// the post doesn't exist, or it's a draft only a logged-in user can preview.
export default function PostFallback({ id }: { id: string }) {
  const [state, setState] = useState<'loading' | 'found' | 'not-found'>('loading');
  const [post, setPost] = useState<Post | null>(null);

  useEffect(() => {
    const token = getStoredToken();
    // route the "no token" case through the same promise chain so every
    // setState call happens from a callback, not synchronously in the effect body
    const fetchPost = token ? getPost(id, token) : Promise.resolve(null);

    fetchPost
      .then((data) => {
        if (data) {
          setPost(data);
          setState('found');
        } else {
          setState('not-found');
        }
      })
      .catch(() => setState('not-found'));
  }, [id]);

  if (state === 'loading') return <p className="empty-state">Caricamento...</p>;
  if (state === 'not-found') notFound();
  return post ? <PostBody post={post} /> : null;
}
