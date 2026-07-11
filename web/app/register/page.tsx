import RegisterForm from '@/components/RegisterForm';

// Thin route wrapper — all the actual logic lives in RegisterForm (a Client
// Component), so this stays a Server Component with just layout.
export default function RegisterPage() {
  return (
    <main className="auth-page">
      <RegisterForm />
    </main>
  );
}
