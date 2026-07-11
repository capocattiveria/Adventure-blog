import { ComponentProps } from 'react';

// Thin wrapper around <input> that applies the shared .input style.
// className is fixed, not merged from props — any className passed in is
// silently overridden (same pattern as Button/Textarea).
export default function Input(props: ComponentProps<'input'>) {
  return <input {...props} className="input" />;
}
