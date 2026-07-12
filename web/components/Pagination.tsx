import Link from 'next/link';

// Prev/Next pager, shared by the homepage and /tags/[slug]. A plain function
// component (no 'use client') since it's just links — Next.js can render
// and cache it on the server like the rest of the page.
export default function Pagination({
  page,
  totalPages,
  basePath = '/',
  extraParams = {},
}: {
  page: number;
  totalPages: number;
  basePath?: string;
  // Non-pagination query params (e.g. the homepage's year/month/tag filter)
  // to carry over onto the prev/next links, so paging doesn't silently drop
  // an active filter.
  extraParams?: Record<string, string>;
}) {
  if (totalPages <= 1) return null;

  function hrefFor(targetPage: number): string {
    const params = new URLSearchParams(extraParams);
    if (targetPage > 1) params.set('page', String(targetPage));
    const qs = params.toString();
    return qs ? `${basePath}?${qs}` : basePath;
  }

  const prevHref = hrefFor(page - 1);
  const nextHref = hrefFor(page + 1);

  return (
    <nav className="pagination" aria-label="Pagination">
      {page > 1 ? (
        <Link href={prevHref} className="pagination-link">&larr; Newer</Link>
      ) : (
        <span className="pagination-link pagination-disabled">&larr; Newer</span>
      )}

      <span className="pagination-status">Page {page} of {totalPages}</span>

      {page < totalPages ? (
        <Link href={nextHref} className="pagination-link">Older &rarr;</Link>
      ) : (
        <span className="pagination-link pagination-disabled">Older &rarr;</span>
      )}
    </nav>
  );
}
