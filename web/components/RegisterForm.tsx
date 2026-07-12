'use client';

import { useState } from 'react';
import { register } from '@/services/authService';
import Input from '@/components/ui/Input';
import Button from '@/components/ui/Button';
import FormError from '@/components/ui/FormError';

// Registration form for /register. Doesn't log the user in automatically —
// shows a success message with a link to /login instead, since register()
// only returns the created account, not a token.
export default function RegisterForm() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);

  async function handleSubmit(e: { preventDefault(): void }) {
    e.preventDefault();
    if (password !== confirm) {
      setError('Passwords do not match');
      return;
    }
    setLoading(true);
    setError(null);

    try {
      await register({ email, password });
      setSuccess(true);
    } catch (e: any) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  }

  if (success) {
    return (
      <div className="success-box">
        <p className="success-message">Account created successfully!</p>
        <a href="/admin/login" className="link">
          Go to sign in
        </a>
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit} className="form">
      <h1 className="form-title">Create an account</h1>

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

      <Input
        type="password"
        placeholder="Confirm password"
        value={confirm}
        onChange={(e) => setConfirm(e.target.value)}
        required
      />

      <FormError message={error} />

      <Button type="submit" disabled={loading}>
        {loading ? 'Signing up...' : 'Sign up'}
      </Button>

      <p className="form-footer">
        Already have an account?{' '}
        <a href="/admin/login" className="link">
          Sign in
        </a>
      </p>
    </form>
  );
}
