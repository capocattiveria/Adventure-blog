import fs from 'fs';
import path from 'path';

const FALLBACK = 'This page is coming soon.';

// Module-level cache, same as siteConfig: the file is read at most once per
// server process — edit app/content/about.md and restart/redeploy to see
// changes, not just refresh the page.
let cached: string | null = null;

// Reads app/content/about.md once per server process. A missing file falls
// back to a placeholder instead of crashing the page.
export function getAboutContent(): string {
  if (cached) return cached;

  try {
    const filePath = path.join(process.cwd(), 'app', 'content', 'about.md');
    cached = fs.readFileSync(filePath, 'utf-8');
  } catch (err) {
    console.warn('[about] falling back to placeholder:', err instanceof Error ? err.message : err);
    cached = FALLBACK;
  }

  return cached;
}
