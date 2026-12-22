'use client';

import { create } from 'zustand';
import { persist } from 'zustand/middleware';

interface WorkspaceState {
  currentWorkspaceId: string | null;
  lastProjectId: string | null;
  setCurrentWorkspaceId: (workspaceId: string | null) => void;
  setLastProjectId: (projectId: string) => void;
}

export const useWorkspaceStore = create<WorkspaceState>()(
  persist(
    (set) => ({
      currentWorkspaceId: null,
      setCurrentWorkspaceId: (workspaceId) => set({ currentWorkspaceId: workspaceId }),
      lastProjectId: null,
      setLastProjectId: (projectId) => set({ lastProjectId: projectId }),
    }),
    {
      name: 'pm-current-workspace',
    },
  ),
);
