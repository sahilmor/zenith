'use client';

import { useEffect } from 'react';
import { wakeServer } from '@/lib/api/client';

/** Wakes the API as soon as a sign-in page opens, so the form does not wait for it. */
export function WakeServer() {
  useEffect(wakeServer, []);
  return null;
}
