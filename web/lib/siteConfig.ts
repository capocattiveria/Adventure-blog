import fs from 'fs';
import path from 'path';
import { parse } from 'yaml';

// One icon link shown below the homepage intro (see SocialLinks). platform
// picks the icon (github, twitter/x, instagram, linkedin, youtube, twitch,
// strava, email/mail, rss — anything else falls back to a generic link icon).
export interface SocialLink {
  platform: string;
  url: string;
}

export interface SiteConfig {
  name: string;
  logo: string | null;
  postsPerPage: number;
  socials: SocialLink[];
}

// Used both as the initial value of the in-memory cache and as the fallback
// returned when app/config/site.yaml is missing or fails to parse.
const DEFAULT_CONFIG: SiteConfig = { name: 'Adventure Blog', logo: null, postsPerPage: 6, socials: [] };

// Falls back to the default for anything that isn't a positive integer —
// 0, negative, non-numeric, or missing would otherwise make the homepage
// paginate into an infinite number of empty pages.
function normalizePostsPerPage(value: unknown): number {
  const n = Number(value);
  return Number.isInteger(n) && n > 0 ? n : DEFAULT_CONFIG.postsPerPage;
}

// Normalizes the logo field into something usable as an <img src>:
// - full URLs pass through unchanged
// - "public/foo.svg" (files placed under web/public/) becomes "/foo.svg",
//   since Next serves that directory's contents at the root
// - anything already starting with "/" passes through unchanged
function normalizeLogo(logo: unknown): string | null {
  if (typeof logo !== 'string' || logo.trim() === '') return null;
  const trimmed = logo.trim();
  if (trimmed.startsWith('http://') || trimmed.startsWith('https://') || trimmed.startsWith('/')) {
    return trimmed;
  }
  if (trimmed.startsWith('public/')) {
    return '/' + trimmed.slice('public/'.length);
  }
  return '/' + trimmed;
}

// Keeps only well-formed entries (both platform and url present, non-empty
// strings) rather than erroring — a typo'd entry just doesn't show up as an
// icon instead of taking the whole site.yaml down with it.
function normalizeSocials(value: unknown): SocialLink[] {
  if (!Array.isArray(value)) return [];

  const socials: SocialLink[] = [];
  for (const entry of value) {
    if (entry && typeof entry === 'object') {
      const { platform, url } = entry as Record<string, unknown>;
      if (typeof platform === 'string' && platform.trim() !== '' && typeof url === 'string' && url.trim() !== '') {
        socials.push({ platform: platform.trim().toLowerCase(), url: url.trim() });
      }
    }
  }
  return socials;
}

// Module-level cache: the file is read at most once per server process
// (per Next.js worker), not once per request — a redeploy/restart is what
// picks up edits to site.yaml, not a page refresh.
let cached: SiteConfig | null = null;

// Reads and parses app/config/site.yaml once per server process. A missing
// or malformed file falls back to defaults instead of crashing the site.
export function getSiteConfig(): SiteConfig {
  if (cached) return cached;

  try {
    const filePath = path.join(process.cwd(), 'app', 'config', 'site.yaml');
    const raw = fs.readFileSync(filePath, 'utf-8');
    const data = parse(raw) ?? {};

    cached = {
      name: typeof data.name === 'string' && data.name.trim() !== '' ? data.name.trim() : DEFAULT_CONFIG.name,
      logo: normalizeLogo(data.logo),
      postsPerPage: normalizePostsPerPage(data.postsPerPage),
      socials: normalizeSocials(data.socials),
    };
  } catch (err) {
    console.warn('[siteConfig] falling back to defaults:', err instanceof Error ? err.message : err);
    cached = DEFAULT_CONFIG;
  }

  return cached;
}
