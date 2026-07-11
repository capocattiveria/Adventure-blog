'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { decodeToken, getStoredToken } from '@/services/authService';

// Login-state-aware nav link for the public homepage header. Starts logged
// out (matching the server-rendered HTML, which has no access to
// localStorage) and flips to "Dashboard" after mount if a token is found.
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
