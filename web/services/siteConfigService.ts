import { SiteConfig } from '@/types/site';

// Hits this Next.js app's own Route Handler (not the Go backend) — used by
// Client Components that can't read app/config/site.yaml directly.
export async function getSiteConfig(): Promise<SiteConfig> {
  const res = await fetch('/api/site-config');
  if (!res.ok) throw new Error('Errore nel caricamento della configurazione');
  return res.json();
}
