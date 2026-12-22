import type { Metadata } from 'next';
import { Archivo } from 'next/font/google';
import '@/styles/globals.css';
import { AppProviders } from '@/providers/app-providers';

const archivo = Archivo({
  subsets: ['latin'],
  weight: ['400', '500', '600', '800'],
  variable: '--font-archivo',
});

export const metadata: Metadata = {
  title: 'Zenith',
  description: 'A live task board for small teams.',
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
      </body>
    </html>
  );
}
