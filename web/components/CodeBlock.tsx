'use client';

import { useState, type ReactNode, type ReactElement } from 'react';
import type { Components } from 'react-markdown';

// Rebuilds a code block's plain text from its already-rendered React tree
// instead of reading the DOM (e.g. via .textContent/.innerText). This
// matters because rehype-highlight-code-lines wraps each line in its own
// inline-block <span class="code-line"> without a literal "\n" between
// them — DOM text extraction would otherwise jam every line together.
function getText(node: ReactNode): string {
  if (node == null || typeof node === 'boolean') return '';
  if (typeof node === 'string' || typeof node === 'number') return String(node);
  if (Array.isArray(node)) return node.map(getText).join('');
  if (typeof node === 'object' && 'props' in node) {
    return getText((node as ReactElement<{ children?: ReactNode }>).props.children);
  }
  return '';
}

// children here are the line spans rehype-highlight-code-lines produces
// (one per source line) — join them back with real newlines.
function getCodeText(children: ReactNode): string {
  const nodes = Array.isArray(children) ? children : [children];
  const lineNodes = nodes.filter(
    (n): n is ReactElement<{ className?: string }> =>
      typeof n === 'object' &&
      n !== null &&
      'props' in n &&
      typeof (n as ReactElement<{ className?: string }>).props.className === 'string' &&
      (n as ReactElement<{ className?: string }>).props.className!.includes('code-line'),
  );
  if (lineNodes.length > 0) {
    return lineNodes.map(getText).join('\n');
  }
  // fallback for the (unexpected) case where line-wrapping didn't happen
  return getText(children);
}

// Custom renderer for fenced code blocks' <pre> (wired via ReactMarkdown's
// `components` prop in PostBody/PostEditorForm) — adds a copy-to-clipboard
// button without touching the highlighted/numbered markup underneath.
const CodeBlock: Components['pre'] = ({ children, ...props }) => {
  const [copied, setCopied] = useState(false);

  // fenced blocks are always <pre><code>...</code></pre> — reach into the
  // single <code> child to get the actual line spans.
  const codeElement = Array.isArray(children) ? children[0] : children;
  const codeChildren =
    typeof codeElement === 'object' && codeElement !== null && 'props' in codeElement
      ? (codeElement as ReactElement<{ children?: ReactNode }>).props.children
      : null;

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(getCodeText(codeChildren));
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      // clipboard access can fail (permissions, insecure context) — nothing
      // useful to do beyond leaving the button in its normal state
    }
  }

  return (
    <div className="code-block">
      <button type="button" className="code-copy-button" onClick={handleCopy}>
        {copied ? 'Copied!' : 'Copy'}
      </button>
      <pre {...props}>{children}</pre>
    </div>
  );
};

export default CodeBlock;
