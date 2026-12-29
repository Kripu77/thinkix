import type { AssistantUsage } from '@thinkix/ai';
import { create } from 'zustand';

interface AgentStore {
  isOpen: boolean;
  isConfigured: boolean;
  /** The board elements the next message is about. */
  askedIds: string[];
  /** Only ever what the server last said. Missing when nothing is limited. */
  usage?: AssistantUsage;
  toggle: () => void;
  close: () => void;
  askAbout: (ids: string[]) => void;
  clearAsked: () => void;
}

export const useAgentStore = create<AgentStore>((set) => ({
  isOpen: false,
  isConfigured: true,
  askedIds: [],
  toggle: () => set(({ isOpen }) => ({ isOpen: !isOpen })),
  close: () => set({ isOpen: false }),
  askAbout: (askedIds) => set({ isOpen: true, askedIds }),
  clearAsked: () => set({ askedIds: [] }),
}));

export async function readAgentConfig(signal: AbortSignal): Promise<void> {
  try {
    const response = await fetch('/api/agent', { cache: 'no-store', signal });
    const { isConfigured, usage }: Pick<AgentStore, 'isConfigured' | 'usage'> = await response.json();
    useAgentStore.setState({ isConfigured, usage });
  } catch {
    // What the pane already shows stays until it is opened again.
  }
}
