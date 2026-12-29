import { create } from 'zustand';

interface AgentStore {
  isOpen: boolean;
  /** The board elements the next message is about. */
  askedIds: string[];
  toggle: () => void;
  close: () => void;
  askAbout: (ids: string[]) => void;
  clearAsked: () => void;
}

export const useAgentStore = create<AgentStore>((set) => ({
  isOpen: false,
  askedIds: [],
  toggle: () => set(({ isOpen }) => ({ isOpen: !isOpen })),
  close: () => set({ isOpen: false }),
  askAbout: (askedIds) => set({ isOpen: true, askedIds }),
  clearAsked: () => set({ askedIds: [] }),
}));
