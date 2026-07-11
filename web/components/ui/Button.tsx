import { ComponentProps } from 'react';

// Thin wrapper around <button> that applies the shared .button style.
// className is fixed, not merged from props — any className passed in is
// silently overridden (same pattern as Input/Textarea).
export default function Button(props: ComponentProps<'button'>) {
  return <button {...props} className="button" />;
}
