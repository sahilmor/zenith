import type { Metadata } from 'next';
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

// Sets dark mode before the first paint, so a dark choice never flashes light.
const themeScript = `try{var p=JSON.parse(localStorage.getItem('zenith-theme')||'{}').state;p=p&&p.preference;if(p==='dark'||(p==='system'&&matchMedia('(prefers-color-scheme: dark)').matches))document.documentElement.classList.add('dark')}catch(e){}`;

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" className={archivo.variable} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body className="antialiased">
        <AppProviders>{children}</AppProviders>
        <CookieNotice />
      </body>
    </html>
  );
}
