import { ComponentProps } from 'react';

// Thin wrapper around <textarea> that applies the shared .textarea style.
// className is fixed, not merged from props — any className passed in is
// silently overridden (same pattern as Input/Button).
export default function Textarea(props: ComponentProps<'textarea'>) {
  return <textarea {...props} className="textarea" />;
}
