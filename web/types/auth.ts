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

export interface TokenPayload {
  sub: string;
  email: string;
  is_admin: boolean;
  exp: number;
}
