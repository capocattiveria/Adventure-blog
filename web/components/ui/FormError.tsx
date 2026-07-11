// Renders nothing when there's no error — callers can pass message
// unconditionally instead of guarding with {error && <FormError .../>}.
export default function FormError({ message }: { message: string | null }) {
  if (!message) return null;
  return <p className="form-error">{message}</p>;
}
