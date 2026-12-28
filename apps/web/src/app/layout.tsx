import type { Metadata, Viewport } from 'next';
import { Archivo } from 'next/font/google';
import '@/styles/globals.css';
import { CookieNotice } from '@/components/common/cookie-notice';
import { siteDescription, siteUrl } from '@/lib/site';
import { AppProviders } from '@/providers/app-providers';

const archivo = Archivo({
  subsets: ['latin'],
  weight: ['400', '500', '600', '800'],
  variable: '--font-archivo',
});

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: { default: 'Zenith', template: '%s | Zenith' },
  description: siteDescription,
  applicationName: 'Zenith',
  openGraph: { type: 'website', siteName: 'Zenith', locale: 'en_US' },
  twitter: { card: 'summary_large_image' },
  // From Google Search Console, when the site is verified with a tag instead of a DNS record.
  verification: { google: process.env.NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION ?? null },
  appleWebApp: { capable: true, title: 'Zenith' },
};

// Installed on a phone, Zenith draws under the clock and the home bar. globals.css keeps clear of them.
export const viewport: Viewport = { viewportFit: 'cover' };

// Before the first paint, so a dark choice never flashes light and a hidden sidebar never shows.
// It also marks the installed app, and keeps the browser's offer to install for the /install page.
const startScript = `addEventListener('beforeinstallprompt',function(e){e.preventDefault();window.installOffer=e});addEventListener('appinstalled',function(){delete window.installOffer});try{if(window.Capacitor||matchMedia('(display-mode: standalone)').matches)document.documentElement.dataset.app='';var p=JSON.parse(localStorage.getItem('zenith-theme')||'{}').state;p=p&&p.preference;if(p==='dark'||(p==='system'&&matchMedia('(prefers-color-scheme: dark)').matches))document.documentElement.classList.add('dark');if(JSON.parse(localStorage.getItem('zenith-sidebar')||'{}').state?.collapsed)document.documentElement.dataset.sidebar='hidden'}catch(e){}`;

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" className={archivo.variable} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: startScript }} />
      </head>
      <body className="antialiased">
        <AppProviders>{children}</AppProviders>
        <CookieNotice />
      </body>
    </html>
  );
}
