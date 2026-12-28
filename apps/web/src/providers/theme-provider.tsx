'use client';

import { useEffect, useState, type ReactNode } from 'react';
import { useThemeStore } from '@/stores/theme-store';

export function ThemeProvider({ children }: Readonly<{ children: ReactNode }>) {
  const preference = useThemeStore((state) => state.preference);
  const [systemDark, setSystemDark] = useState(false);

  useEffect(() => {
    const query = window.matchMedia('(prefers-color-scheme: dark)');
    setSystemDark(query.matches);
    const handleChange = (event: MediaQueryListEvent) => setSystemDark(event.matches);
    query.addEventListener('change', handleChange);
    return () => query.removeEventListener('change', handleChange);
  }, []);

  useEffect(() => {
    const root = document.documentElement;
    const isDark = preference === 'dark' || (preference === 'system' && systemDark);
    root.classList.toggle('dark', isDark);
    root.classList.toggle('light', !isDark);
    root.style.colorScheme = isDark ? 'dark' : 'light';
    // In the Android app the clock sits on the page, so it follows its theme. Before Chrome 140 it
    // sits above the page, on a strip that stays light.
    if ('Capacitor' in window) {
      const onPage = Number(/Chrome\/(\d+)/.exec(navigator.userAgent)?.[1]) >= 140;
      void import('@capacitor/core').then(({ SystemBars, SystemBarsStyle }) =>
        SystemBars.setStyle({
          style: isDark && onPage ? SystemBarsStyle.Dark : SystemBarsStyle.Light,
        }),
      );
    }
  }, [preference, systemDark]);

  return children;
}
