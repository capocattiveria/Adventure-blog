'use client';

import { useEffect, useState } from 'react';
import { getSiteConfig } from '@/services/siteConfigService';
import { SiteConfig } from '@/types/site';

const DEFAULT_SITE: SiteConfig = { name: 'Adventure Blog', logo: null };

// Client-side counterpart to lib/siteConfig.ts's getSiteConfig() — Client
// Components can't touch fs directly, so this fetches the same config via
// the /api/site-config Route Handler instead. Starts from the default so
// there's no flash of empty text in the common case.
export function useSiteConfig(): SiteConfig {
  const [site, setSite] = useState<SiteConfig>(DEFAULT_SITE);

  useEffect(() => {
    getSiteConfig()
      .then(setSite)
      .catch(() => {});
  }, []);

  return site;
}
