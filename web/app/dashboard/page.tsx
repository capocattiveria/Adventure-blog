'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';

function getEmailFromToken(): string | null {
  if (typeof window === 'undefined') return null;
  const token = localStorage.getItem('token');
  if (!token) return null;
  // decode the JWT payload (base64) to read the email
  const payload = JSON.parse(atob(token.split('.')[1]));
  return payload.email;
}

export default function DashboardPage() {
  const [email] = useState(getEmailFromToken);
  const router = useRouter();

  useEffect(() => {
    if (!localStorage.getItem('token')) {
      router.push('/login');
    }
  }, [router]);

  function handleLogout() {
    localStorage.removeItem('token');
    router.push('/login');
  }

  return (
    <main className="dashboard">
      <div className="dashboard-inner">
        <div className="dashboard-header">
          <h1 className="dashboard-title">Adventure Blog</h1>
          <button onClick={handleLogout} className="logout-button">
            Log out
          </button>
        </div>
        <p className="welcome-text">Welcome, <strong>{email}</strong></p>
      </div>
    </main>
  );
}
