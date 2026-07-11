'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { decodeToken, getStoredToken } from '@/services/authService';

export default function AuthNav() {
  const [loggedIn, setLoggedIn] = useState(false);

  useEffect(() => {
    // deferred via a microtask so setState happens from a callback, not
    // synchronously in the effect body (react-hooks/set-state-in-effect)
    Promise.resolve().then(() => {
      const token = getStoredToken();
      setLoggedIn(!!token && !!decodeToken(token));
    });
  }, []);

  if (!loggedIn) {
    return <Link href="/login" className="nav-link">Sign in</Link>;
  }

  return <Link href="/dashboard" className="nav-link">Dashboard</Link>;
}
