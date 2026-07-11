'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { decodeToken, getStoredToken } from '@/services/authService';

export default function AuthNav() {
  const [loggedIn, setLoggedIn] = useState(false);

  useEffect(() => {
    const token = getStoredToken();
    setLoggedIn(!!token && !!decodeToken(token));
  }, []);

  if (!loggedIn) {
    return <Link href="/login" className="nav-link">Sign in</Link>;
  }

  return <Link href="/dashboard" className="nav-link">Dashboard</Link>;
}
