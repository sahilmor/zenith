// Next runs this before the app starts, so errors during start-up are reported too.
import '@/lib/error-tracking';

// The offline page. The Android app has its own, and a browser that says no just goes without.
if (
  process.env.NODE_ENV === 'production' &&
  'serviceWorker' in navigator &&
  !('Capacitor' in window)
)
  navigator.serviceWorker.register('/sw.js').catch(() => undefined);
