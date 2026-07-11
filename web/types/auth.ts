// LoginRequest doubles as the register request body — both endpoints take
// the same { email, password } shape.
export interface LoginRequest {
  email: string;
  password: string;
}

export interface LoginResponse {
  token: string;
}

export interface User {
  id: string;
  email: string;
  created_at: string;
}

// TokenPayload is the decoded JWT payload (see authService.decodeToken).
// is_admin is computed server-side at login time from the ADMIN_EMAILS
// allowlist — it's a snapshot, not live, so it won't reflect an allowlist
// change until the user logs in again.
export interface TokenPayload {
  sub: string;
  email: string;
  is_admin: boolean;
  exp: number;
}
