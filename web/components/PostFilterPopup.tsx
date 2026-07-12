'use client';

import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { TagRef } from '@/types/post';

const MONTH_NAMES = Array.from({ length: 12 }, (_, i) =>
  new Intl.DateTimeFormat('en-US', { month: 'long' }).format(new Date(2000, i, 1)),
);

interface PostFilterPopupProps {
  years: number[];
  tags: TagRef[];
  initialYear?: number;
  initialMonth?: number;
  initialTag?: string;
}

// Single "Filter" button that opens a popup with year/month/tag selects.
// All three combine with AND on the backend (see PostRepository.
// ListPublishedPage) — picking a year and a tag means "posts from that year
// AND with that tag", not either one. Applying navigates the homepage to
// the matching query string; page is intentionally dropped so a new filter
// always starts back at page 1.
export default function PostFilterPopup({ years, tags, initialYear, initialMonth, initialTag }: PostFilterPopupProps) {
  const router = useRouter();
  const containerRef = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [year, setYear] = useState(initialYear ? String(initialYear) : '');
  const [month, setMonth] = useState(initialMonth ? String(initialMonth) : '');
  const [tag, setTag] = useState(initialTag ?? '');

  useEffect(() => {
    function handleClickOutside(e: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const activeCount = [initialYear, initialMonth, initialTag].filter(Boolean).length;

  function apply() {
    const params = new URLSearchParams();
    if (year) params.set('year', year);
    if (month) params.set('month', month);
    if (tag) params.set('tag', tag);
    const qs = params.toString();
    router.push(qs ? `/?${qs}` : '/');
    setOpen(false);
  }

  function clear() {
    setYear('');
    setMonth('');
    setTag('');
    router.push('/');
    setOpen(false);
  }

  return (
    <div className="post-filter" ref={containerRef}>
      <button type="button" className="post-filter-button" onClick={() => setOpen((v) => !v)}>
        Filter{activeCount > 0 ? ` (${activeCount})` : ''}
      </button>

      {open && (
        <div className="post-filter-panel">
          <label className="post-filter-field">
            Year
            <select className="input" value={year} onChange={(e) => setYear(e.target.value)}>
              <option value="">All years</option>
              {years.map((y) => (
                <option key={y} value={y}>{y}</option>
              ))}
            </select>
          </label>

          <label className="post-filter-field">
            Month
            <select className="input" value={month} onChange={(e) => setMonth(e.target.value)}>
              <option value="">All months</option>
              {MONTH_NAMES.map((name, i) => (
                <option key={name} value={i + 1}>{name}</option>
              ))}
            </select>
          </label>

          <label className="post-filter-field">
            Tag
            <select className="input" value={tag} onChange={(e) => setTag(e.target.value)}>
              <option value="">All tags</option>
              {tags.map((t) => (
                <option key={t.slug} value={t.slug}>{t.name}</option>
              ))}
            </select>
          </label>

          <div className="post-filter-actions">
            <button type="button" className="post-filter-clear" onClick={clear}>Clear</button>
            <button type="button" className="button post-filter-apply" onClick={apply}>Apply</button>
          </div>
        </div>
      )}
    </div>
  );
}
