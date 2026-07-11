import { ComponentProps, forwardRef } from 'react';

// Thin wrapper around <textarea> that applies the shared .textarea style.
// className is fixed, not merged from props — any className passed in is
// silently overridden (same pattern as Input/Button).
// Forwards its ref (unlike Input/Button) so callers can read/set
// selectionStart/selectionEnd — see PostEditorForm's cursor-insert logic.
const Textarea = forwardRef<HTMLTextAreaElement, ComponentProps<'textarea'>>((props, ref) => {
  return <textarea ref={ref} {...props} className="textarea" />;
});

Textarea.displayName = 'Textarea';

export default Textarea;
