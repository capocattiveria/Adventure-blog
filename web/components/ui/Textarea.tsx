import { ComponentProps } from 'react';

export default function Textarea(props: ComponentProps<'textarea'>) {
  return <textarea {...props} className="textarea" />;
}
