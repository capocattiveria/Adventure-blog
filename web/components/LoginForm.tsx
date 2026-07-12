'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { login } from '@/services/authService';
import { useSiteConfig } from '@/hooks/useSiteConfig';
import Input from '@/components/ui/Input';
import Button from '@/components/ui/Button';
import FormError from '@/components/ui/FormError';

// Login form for /admin/login. On success, stores the JWT in localStorage
// (the only place auth state lives client-side — see authService.getStoredToken)
// and redirects to the admin dashboard.
export default function LoginForm() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const site = useSiteConfig();
  const router = useRouter();

  async function handleSubmit(e: { preventDefault(): void }) {
    e.preventDefault();
    setLoading(true);
    setError(null);

    try {
      const { token } = await login({ email, password });
      localStorage.setItem('token', token);
      router.push('/admin');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Unexpected error');
    } finally {
      setLoading(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="form">
      <h1 className="form-title">
        {site.logo && (
          // eslint-disable-next-line @next/next/no-img-element -- small, rarely-changing static asset from config
          <img src={site.logo} alt="" className="form-logo" />
        )}
        {site.name}
      </h1>

      <Input
        type="email"
        placeholder="Email"
        value={email}
        onChange={(e) => setEmail(e.target.value)}
        required
      />

      <Input
        type="password"
        placeholder="Password"
        value={password}
        onChange={(e) => setPassword(e.target.value)}
        required
      />

      <FormError message={error} />

      <Button type="submit" disabled={loading}>
        {loading ? 'Signing in...' : 'Sign in'}
      </Button>

      <p className="form-footer">
        Don&apos;t have an account?{' '}
        <a href="/register" className="link">
          Sign up
        </a>
      </p>
    </form>
  );
}
