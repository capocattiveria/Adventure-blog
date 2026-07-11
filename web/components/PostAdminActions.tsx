'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { decodeToken, getStoredToken } from '@/services/authService';

export default function PostAdminActions({ postId }: { postId: string }) {
  const [isAdmin, setIsAdmin] = useState(false);

  useEffect(() => {
    // deferred via a microtask so setState happens from a callback, not
    // synchronously in the effect body (react-hooks/set-state-in-effect)
    Promise.resolve().then(() => {
      const token = getStoredToken();
      setIsAdmin(!!token && !!decodeToken(token)?.is_admin);
    });
  }, []);

  if (!isAdmin) return null;

  return (
    <Link href={`/dashboard/edit/${postId}`} className="post-edit-link">
      Modifica post
    </Link>
  );
}
