'use client';

import { useSyncExternalStore } from 'react';

declare global {
  interface Window {
    /** The browser's offer to install Zenith, kept by the script in layout.tsx. Not in Safari or Firefox. */
    installOffer?: Event & { prompt: () => Promise<unknown> };
  }
}

const subscribe = (notify: () => void) => {
  window.addEventListener('beforeinstallprompt', notify);
  window.addEventListener('appinstalled', notify);
  return () => {
    window.removeEventListener('beforeinstallprompt', notify);
    window.removeEventListener('appinstalled', notify);
  };
};

/** Only there when the browser can install Zenith itself. */
export function InstallButton() {
  const offer = useSyncExternalStore(
    subscribe,
    () => window.installOffer,
    () => undefined,
  );
  if (!offer) return null;
  return (
    <button
      type="button"
      onClick={() => void offer.prompt()}
      className="mt-8 cursor-pointer bg-accent px-5 py-5 text-xl font-semibold text-accent-ink hover:bg-ink hover:text-bg"
    >
      Install Zenith
    </button>
  );
}
