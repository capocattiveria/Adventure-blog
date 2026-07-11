import { LoginRequest, LoginResponse, TokenPayload, User } from '@/types/auth';

const BASE_URL = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:8080';

// getStoredToken reads the JWT from localStorage. Guards against
// server-side rendering, where localStorage doesn't exist — Server
// Components and the initial render of Client Components run on the
// server, so this must never throw there.
export function getStoredToken(): string | null {
  if (typeof window === 'undefined') return null;
  return localStorage.getItem('token');
}

// Decodes the JWT payload client-side (no signature check — the backend is
// the source of truth for every actual authorization decision; this is only
// used to drive UI, like showing "Dashboard" vs "Sign in" or an edit link).
export function decodeToken(token: string): TokenPayload | null {
  try {
    return JSON.parse(atob(token.split('.')[1]));
  } catch {
    return null;
  }
}

// login exchanges credentials for a JWT. Callers are responsible for
// storing the returned token (see LoginForm, which puts it in localStorage).
export async function login(data: LoginRequest): Promise<LoginResponse> {
  const res = await fetch(`${BASE_URL}/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data),
  });

  if (!res.ok) {
    throw new Error('Invalid credentials');
  }

  return res.json();
}

// register creates a new account. Does not log the user in — it returns
// the created User, not a token; RegisterForm sends them to /login after.
export async function register(data: LoginRequest): Promise<User> {
  const res = await fetch(`${BASE_URL}/auth/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data),
  });

  if (!res.ok) {
    throw new Error('Registration failed');
  }

  return res.json();
}
