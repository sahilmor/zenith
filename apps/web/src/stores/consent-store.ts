'use client';

import { create } from 'zustand';
import { persist } from 'zustand/middleware';

export type Consent = 'accepted' | 'rejected' | null;

interface ConsentState {
  /** Null until the person chooses. Nothing optional runs before that. */
  consent: Consent;
  setConsent: (consent: Consent) => void;
}

export const useConsentStore = create<ConsentState>()(
  persist((set) => ({ consent: null, setConsent: (consent) => set({ consent }) }), {
    name: 'zenith-consent',
  }),
);
