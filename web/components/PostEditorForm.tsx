'use client';

import { useRef, useState } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import rehypeHighlight from 'rehype-highlight';
import rehypeHighlightLines from 'rehype-highlight-code-lines';
import Input from '@/components/ui/Input';
import Textarea from '@/components/ui/Textarea';
import Button from '@/components/ui/Button';
import FormError from '@/components/ui/FormError';
import CodeBlock from '@/components/CodeBlock';
import TagInput from '@/components/TagInput';
import { getStoredToken } from '@/services/authService';
import { deletePostImage, uploadPostImage } from '@/services/postService';
import { CreatePostInput, PostImageRef } from '@/types/post';

interface PostEditorFormProps {
  // The post this form edits — always a real, already-created post (even for
  // "new post": see app/admin/new/page.tsx, which creates an empty draft
  // and redirects into the edit flow before this form ever renders). That's
  // what lets image uploads happen immediately instead of waiting for submit.
  postId: string;
  initialTitle?: string;
  initialDescription?: string;
  initialContent?: string;
  initialPublish?: boolean;
  initialImages?: PostImageRef[];
  initialTags?: string[];
  submitLabel: string;
  submittingLabel: string;
  onSubmit: (input: CreatePostInput) => Promise<void>;
}

// Shared form for both "new post" and "edit post" — title/description/content
// fields with a live markdown preview, plus an image picker. Unlike the old
// "stage until submit" design, picking a file uploads it immediately (the
// post already exists by the time this form renders) and inserts its
// markdown reference at the cursor, so it can be placed inline in the prose
// — not just tacked onto a separate gallery. Any image can also be removed
// again (uploaded moments ago, or from a previous save) straight from the grid.
export default function PostEditorForm({
  postId,
  initialTitle = '',
  initialDescription = '',
  initialContent = '',
  initialPublish = false,
  initialImages = [],
  initialTags = [],
  submitLabel,
  submittingLabel,
  onSubmit,
}: PostEditorFormProps) {
  const [title, setTitle] = useState(initialTitle);
  const [description, setDescription] = useState(initialDescription);
  const [content, setContent] = useState(initialContent);
  const [publish, setPublish] = useState(initialPublish);
  const [images, setImages] = useState<PostImageRef[]>(initialImages);
  const [tags, setTags] = useState<string[]>(initialTags);
  const [uploading, setUploading] = useState(false);
  const [removingId, setRemovingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  // Inserts text at the textarea's current cursor position (replacing any
  // selection), then restores focus/cursor right after the inserted text.
  // Falls back to appending at the end if the textarea ref isn't available
  // for some reason (shouldn't normally happen).
  function insertAtCursor(text: string) {
    const el = textareaRef.current;
    if (!el) {
      setContent((prev) => prev + text);
      return;
    }

    const start = el.selectionStart ?? content.length;
    const end = el.selectionEnd ?? content.length;
    const next = content.slice(0, start) + text + content.slice(end);
    setContent(next);

    // wait for React to apply the new value before moving the cursor
    requestAnimationFrame(() => {
      el.focus();
      const pos = start + text.length;
      el.setSelectionRange(pos, pos);
    });
  }

  async function handleFilesSelected(e: React.ChangeEvent<HTMLInputElement>) {
    const files = Array.from(e.target.files ?? []);
    e.target.value = '';
    if (files.length === 0) return;

    const token = getStoredToken();
    if (!token) {
      setError('Your session has expired — please log in again.');
      return;
    }

    setUploading(true);
    setError(null);
    try {
      // sequential, not Promise.all: each upload's `position` depends on
      // how many images already exist, so they must be awaited in order
      for (const file of files) {
        const img = await uploadPostImage(postId, file, images.length, token);
        setImages((prev) => [...prev, img]);
        insertAtCursor(`\n![](${img.url})\n`);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error uploading an image');
    } finally {
      setUploading(false);
    }
  }

  async function handleRemoveImage(img: PostImageRef) {
    const token = getStoredToken();
    if (!token) {
      setError('Your session has expired — please log in again.');
      return;
    }

    setRemovingId(img.id);
    setError(null);
    try {
      await deletePostImage(postId, img.id, token);
      setImages((prev) => prev.filter((i) => i.id !== img.id));
      // best-effort: drop the exact markdown snippet we inserted, if it's
      // still there verbatim — leaves anything you've since edited alone
      setContent((prev) => prev.replace(`\n![](${img.url})\n`, ''));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error removing image');
    } finally {
      setRemovingId(null);
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      await onSubmit({ title, description, content, publish, tags });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unexpected error');
      setSubmitting(false);
    }
  }

  return (
    <form className="editor-grid" onSubmit={handleSubmit}>
      <div className="editor-fields">
        <FormError message={error} />

        <label className="field-label">
          Title
          <Input value={title} onChange={(e) => setTitle(e.target.value)} required />
        </label>

        <label className="field-label">
          Description
          <Input value={description} onChange={(e) => setDescription(e.target.value)} />
        </label>

        <div className="field-label">
          Tags
          <TagInput value={tags} onChange={setTags} />
        </div>

        <label className="field-label">
          Content (Markdown)
          <Textarea
            ref={textareaRef}
            value={content}
            onChange={(e) => setContent(e.target.value)}
            rows={16}
          />
        </label>

        <div className="image-picker">
          <span className="field-label">Images</span>

          <label className="file-picker-button">
            {uploading ? 'Uploading...' : 'Choose files'}
            <input
              type="file"
              accept="image/*"
              multiple
              onChange={handleFilesSelected}
              disabled={uploading}
              className="file-picker-input"
            />
          </label>

          <p className="field-hint">
            Each image uploads right away and is inserted into the content at your cursor —
            move or delete that line to place it wherever you like, or leave it as-is to keep
            it inline where it landed.
          </p>

          {images.length > 0 && (
            <div className="image-picker-grid">
              {images.map((img) => (
                <div className="image-picker-item" key={img.id}>
                  {/* eslint-disable-next-line @next/next/no-img-element -- fixed-size thumbnail grid, next/image not worth the setup here */}
                  <img src={img.url} alt="" />
                  <button
                    type="button"
                    className="image-picker-remove"
                    onClick={() => handleRemoveImage(img)}
                    disabled={removingId === img.id}
                    aria-label="Remove image"
                  >
                    &times;
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>

        <label className="checkbox-field">
          <input
            type="checkbox"
            checked={publish}
            onChange={(e) => setPublish(e.target.checked)}
          />
          Publish immediately
        </label>

        <Button type="submit" disabled={submitting}>
          {submitting ? submittingLabel : submitLabel}
        </Button>
      </div>

      <div className="editor-preview">
        <h2 className="preview-title">Preview</h2>
        <div className="markdown-body">
          <ReactMarkdown
            remarkPlugins={[remarkGfm]}
            rehypePlugins={[rehypeHighlight, [rehypeHighlightLines, { showLineNumbers: true }]]}
            components={{ pre: CodeBlock }}
          >
            {content || '*Write something...*'}
          </ReactMarkdown>
        </div>
      </div>
    </form>
  );
}
