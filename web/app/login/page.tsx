import LoginForm from '@/components/LoginForm';

// Thin route wrapper — all the actual logic lives in LoginForm (a Client
// Component), so this stays a Server Component with just layout.
export default function LoginPage() {
  return (
    <main className="auth-page">
      <LoginForm />
    </main>
  );
}
