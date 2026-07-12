'use client';

import { useEffect, useRef, useState } from 'react';
import { getTags } from '@/services/postService';

interface TagInputProps {
  value: string[];
  onChange: (tags: string[]) => void;
}

// Chip-based tag picker for the admin editor. Type a name and press Enter
// or "," to add it — it's created on the backend only when the post is
// saved (see TagRepository.GetOrCreateByNames), so typing a brand-new name
// here is exactly how a tag gets created. Already-used tags matching what's
// typed so far show up in a dropdown to pick from instead of retyping.
export default function TagInput({ value, onChange }: TagInputProps) {
  const [allTags, setAllTags] = useState<string[]>([]);
  const [input, setInput] = useState('');
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    getTags()
      .then((tags) => setAllTags(tags.map((t) => t.name)))
      .catch(() => {
        // non-critical: the picker still works for typing brand-new tags,
        // it just won't be able to suggest existing ones
      });
  }, []);

  useEffect(() => {
    function handleClickOutside(e: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  function addTag(name: string) {
    const trimmed = name.trim();
    if (trimmed === '' || value.some((t) => t.toLowerCase() === trimmed.toLowerCase())) {
      setInput('');
      return;
    }
    onChange([...value, trimmed]);
    setInput('');
  }

  function removeTag(name: string) {
    onChange(value.filter((t) => t !== name));
  }

  function handleKeyDown(e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key === 'Enter' || e.key === ',') {
      e.preventDefault();
      addTag(input);
    } else if (e.key === 'Backspace' && input === '' && value.length > 0) {
      removeTag(value[value.length - 1]);
    }
  }

  const suggestions = allTags.filter(
    (t) =>
      !value.some((v) => v.toLowerCase() === t.toLowerCase()) &&
      (input === '' || t.toLowerCase().includes(input.toLowerCase())),
  );

  return (
    <div className="tag-input" ref={containerRef}>
      <div className="tag-input-chips">
        {value.map((tag) => (
          <span className="tag-chip" key={tag}>
            {tag}
            <button type="button" onClick={() => removeTag(tag)} aria-label={`Remove tag ${tag}`}>
              &times;
            </button>
          </span>
        ))}
        <input
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={handleKeyDown}
          onFocus={() => setOpen(true)}
          placeholder={value.length === 0 ? 'Add a tag...' : ''}
          className="tag-input-field"
        />
      </div>

      {open && suggestions.length > 0 && (
        <ul className="tag-input-suggestions">
          {suggestions.slice(0, 8).map((tag) => (
            <li key={tag}>
              <button type="button" onClick={() => addTag(tag)}>
                {tag}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
