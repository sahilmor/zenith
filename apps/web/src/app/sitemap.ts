import type { MetadataRoute } from 'next';
import { siteUrl } from '@/lib/site';

// Add /privacy and /terms once their blanks are filled in (see LegalPage).
export default function sitemap(): MetadataRoute.Sitemap {
  return ['', '/signup', '/login'].map((path) => ({ url: `${siteUrl}${path || '/'}` }));
}
