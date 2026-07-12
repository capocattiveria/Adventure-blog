import Link from 'next/link';

// Prev/Next pager for the homepage post list. A plain function component
// (no 'use client') since it's just links — Next.js can render and cache it
// on the server like the rest of the page.
export default function Pagination({
  page,
  totalPages,
}: {
  page: number;
  totalPages: number;
}) {
  if (totalPages <= 1) return null;

  const prevHref = page <= 2 ? '/' : `/?page=${page - 1}`;
  const nextHref = `/?page=${page + 1}`;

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
