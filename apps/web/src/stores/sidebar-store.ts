'use client';

import { create } from 'zustand';

interface SidebarState {
  isMobileOpen: boolean;
  toggleMobile: () => void;
  closeMobile: () => void;
  /** The search menu (Ctrl K) and the shortcuts list (?). */
  commandOpen: boolean;
  setCommandOpen: (open: boolean) => void;
  shortcutsOpen: boolean;
  setShortcutsOpen: (open: boolean) => void;
}

export const useSidebarStore = create<SidebarState>((set) => ({
  isMobileOpen: false,
  toggleMobile: () => set((state) => ({ isMobileOpen: !state.isMobileOpen })),
  closeMobile: () => set({ isMobileOpen: false }),
  commandOpen: false,
  setCommandOpen: (commandOpen) => set({ commandOpen }),
  shortcutsOpen: false,
  setShortcutsOpen: (shortcutsOpen) => set({ shortcutsOpen }),
}));
