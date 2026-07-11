'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { decodeToken, getStoredToken } from '@/services/authService';

// "Edit post" link shown on a post page, but only once we've confirmed
// client-side that the viewer is an admin — renders nothing until then, so
// non-admins (and the pre-hydration server render) never see it flash.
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
      Edit post
    </Link>
  );
}
