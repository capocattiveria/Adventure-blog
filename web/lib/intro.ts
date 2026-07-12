import fs from 'fs';
import path from 'path';

// Module-level cache, same as siteConfig/about: the file is read at most
// once per server process — edit app/content/intro.md and restart/redeploy
// to see changes, not just refresh the page.
let cached: string | null = null;

// Reads app/content/intro.md once per server process. Unlike getAboutContent,
// a missing or empty file falls back to '' rather than a placeholder — the
// homepage intro is optional, so HomePage skips rendering it entirely rather
// than showing a "coming soon" message above the post list.
export function getIntroContent(): string {
  if (cached !== null) return cached;

  try {
    const filePath = path.join(process.cwd(), 'app', 'content', 'intro.md');
    cached = fs.readFileSync(filePath, 'utf-8').trim();
  } catch (err) {
    console.warn('[intro] no intro.md found, skipping homepage intro:', err instanceof Error ? err.message : err);
    cached = '';
  }

  return cached;
}
