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
    <main className="min-h-screen bg-gray-50 p-8">
      <div className="max-w-2xl mx-auto">
        <div className="flex items-center justify-between mb-8">
          <h1 className="text-2xl font-bold text-gray-900">Adventure Blog</h1>
          <button
            onClick={handleLogout}
            className="text-sm text-gray-500 hover:text-red-500 transition-colors"
          >
            Log out
          </button>
        </div>
        <p className="text-gray-700">Welcome, <span className="font-semibold">{email}</span></p>
      </div>
    </main>
  );
}
