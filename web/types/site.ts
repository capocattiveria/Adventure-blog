// SiteConfig is the shape read from web/app/config/site.yaml (see
// lib/siteConfig.ts) and mirrored by the /api/site-config Route Handler for
// Client Components. logo is null when unset — never an empty string.
export interface SiteConfig {
  name: string;
  logo: string | null;
}
