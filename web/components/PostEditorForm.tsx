'use client';

import { useEffect, useRef, useState } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import Input from '@/components/ui/Input';
import Textarea from '@/components/ui/Textarea';
import Button from '@/components/ui/Button';
import FormError from '@/components/ui/FormError';
import { CreatePostInput } from '@/types/post';

interface StagedImage {
  file: File;
  previewUrl: string;
}

interface PostEditorFormProps {
  initialTitle?: string;
  initialDescription?: string;
  initialContent?: string;
  initialPublish?: boolean;
  existingImages?: string[];
  submitLabel: string;
  submittingLabel: string;
  onSubmit: (input: CreatePostInput, newImages: File[]) => Promise<void>;
}

export default function PostEditorForm({
  initialTitle = '',
  initialDescription = '',
  initialContent = '',
  initialPublish = false,
  existingImages = [],
  submitLabel,
  submittingLabel,
  onSubmit,
}: PostEditorFormProps) {
  const [title, setTitle] = useState(initialTitle);
  const [description, setDescription] = useState(initialDescription);
  const [content, setContent] = useState(initialContent);
  const [publish, setPublish] = useState(initialPublish);
  const [images, setImages] = useState<StagedImage[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const imagesRef = useRef(images);
  imagesRef.current = images;

  // revoke any remaining object URLs when the form unmounts
  useEffect(() => {
    return () => {
      imagesRef.current.forEach((img) => URL.revokeObjectURL(img.previewUrl));
    };
  }, []);

  function handleFilesSelected(e: React.ChangeEvent<HTMLInputElement>) {
    const files = Array.from(e.target.files ?? []);
    const staged = files.map((file) => ({ file, previewUrl: URL.createObjectURL(file) }));
    setImages((prev) => [...prev, ...staged]);
    e.target.value = '';
  }

  function handleRemoveImage(index: number) {
    setImages((prev) => {
      URL.revokeObjectURL(prev[index].previewUrl);
      return prev.filter((_, i) => i !== index);
    });
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      await onSubmit({ title, description, content, publish }, images.map((img) => img.file));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Errore imprevisto');
      setSubmitting(false);
    }
  }

  return (
    <form className="editor-grid" onSubmit={handleSubmit}>
      <div className="editor-fields">
        <FormError message={error} />

        <label className="field-label">
          Titolo
          <Input value={title} onChange={(e) => setTitle(e.target.value)} required />
        </label>

        <label className="field-label">
          Descrizione
          <Input value={description} onChange={(e) => setDescription(e.target.value)} />
        </label>

        <label className="field-label">
          Contenuto (Markdown)
          <Textarea value={content} onChange={(e) => setContent(e.target.value)} rows={16} />
        </label>

        {existingImages.length > 0 && (
          <div className="image-picker">
            <span className="field-label">Immagini già caricate</span>
            <div className="image-picker-grid">
              {existingImages.map((url) => (
                <div className="image-picker-item" key={url}>
                  {/* eslint-disable-next-line @next/next/no-img-element -- fixed-size thumbnail grid, next/image not worth the setup here */}
                  <img src={url} alt="" />
                </div>
              ))}
            </div>
          </div>
        )}

        <div className="image-picker">
          <label className="field-label">
            {existingImages.length > 0 ? 'Aggiungi altre immagini' : 'Immagini'}
            <input type="file" accept="image/*" multiple onChange={handleFilesSelected} />
          </label>

          {images.length > 0 && (
            <div className="image-picker-grid">
              {images.map((img, i) => (
                <div className="image-picker-item" key={img.previewUrl}>
                  {/* eslint-disable-next-line @next/next/no-img-element -- local blob: preview, not a remote asset */}
                  <img src={img.previewUrl} alt={`Anteprima ${i + 1}`} />
                  <button
                    type="button"
                    className="image-picker-remove"
                    onClick={() => handleRemoveImage(i)}
                    aria-label="Rimuovi immagine"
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
          Pubblica subito
        </label>

        <Button type="submit" disabled={submitting}>
          {submitting ? submittingLabel : submitLabel}
        </Button>
      </div>

      <div className="editor-preview">
        <h2 className="preview-title">Anteprima</h2>
        <div className="markdown-body">
          <ReactMarkdown remarkPlugins={[remarkGfm]}>
            {content || '*Scrivi qualcosa...*'}
          </ReactMarkdown>
        </div>
      </div>
    </form>
  );
}
