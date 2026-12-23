import type { MetadataRoute } from 'next';
import { siteUrl } from '@/lib/site';

// Private pages are kept out of search with a noindex header (next.config.ts), not blocked here:
// a blocked page can still be listed, because the crawler never gets to see the noindex.
export default function robots(): MetadataRoute.Robots {
  return { rules: { userAgent: '*', allow: '/' }, sitemap: `${siteUrl}/sitemap.xml` };
}
