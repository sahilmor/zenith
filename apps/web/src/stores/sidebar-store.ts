'use client';

import { create } from 'zustand';
import { persist } from 'zustand/middleware';

interface SidebarState {
  isMobileOpen: boolean;
  toggleMobile: () => void;
  closeMobile: () => void;
  /** Hidden on wide screens. The page itself goes by data-sidebar on <html>, see globals.css. */
  collapsed: boolean;
  /** Hides or shows it, whichever kind this screen has. */
  toggleSidebar: () => void;
  /** The parts of the sidebar someone folded, by name. */
  folded: string[];
  toggleFolded: (section: string) => void;
  /** The search menu (Ctrl K) and the shortcuts list (?). */
  commandOpen: boolean;
  setCommandOpen: (open: boolean) => void;
  shortcutsOpen: boolean;
  setShortcutsOpen: (open: boolean) => void;
}

export const useSidebarStore = create<SidebarState>()(
  persist(
    (set, get) => ({
      isMobileOpen: false,
      toggleMobile: () => set((state) => ({ isMobileOpen: !state.isMobileOpen })),
      closeMobile: () => set({ isMobileOpen: false }),
      collapsed: false,
      toggleSidebar: () => {
        if (!window.matchMedia('(min-width: 64rem)').matches) return get().toggleMobile();
        const collapsed = !get().collapsed;
        document.documentElement.dataset.sidebar = collapsed ? 'hidden' : 'shown';
        set({ collapsed });
      },
      folded: [],
      toggleFolded: (section) =>
        set(({ folded }) => ({
          folded: folded.includes(section)
            ? folded.filter((item) => item !== section)
            : [...folded, section],
        })),
      commandOpen: false,
      setCommandOpen: (commandOpen) => set({ commandOpen }),
      shortcutsOpen: false,
      setShortcutsOpen: (shortcutsOpen) => set({ shortcutsOpen }),
    }),
    {
      name: 'zenith-sidebar',
      partialize: ({ collapsed, folded }) => ({ collapsed, folded }),
    },
  ),
);
