import type { MetadataRoute } from 'next';
import { siteDescription } from '@/lib/site';

// Lets people add Zenith to their home screen and open it like an app.
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'Zenith',
    short_name: 'Zenith',
    description: siteDescription,
    start_url: '/dashboard',
    display: 'standalone',
    background_color: '#f4f4f1',
    theme_color: '#1f3bff',
    icons: [
      { src: '/icon/192', sizes: '192x192', type: 'image/png' },
      { src: '/icon/512', sizes: '512x512', type: 'image/png' },
      { src: '/icon/512', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
  };
}
