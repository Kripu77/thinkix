import type { AssistantUsage } from '@thinkix/ai';
import { create } from 'zustand';

interface AgentStore {
  isOpen: boolean;
  isConfigured: boolean;
  needsSignIn: boolean;
  askedIds: string[];
  speech: 'off' | 'listening' | 'unheard';
  model?: { name: string };
  usage?: AssistantUsage;
  toggle: () => void;
  close: () => void;
  askAbout: (ids: string[]) => void;
  clearAsked: () => void;
}

export const useAgentStore = create<AgentStore>((set) => ({
  isOpen: false,
  isConfigured: true,
  needsSignIn: false,
  askedIds: [],
  speech: 'off',
  toggle: () => set(({ isOpen }) => ({ isOpen: !isOpen, speech: 'off' })),
  close: () => set({ isOpen: false, speech: 'off' }),
  askAbout: (askedIds) => set({ isOpen: true, askedIds }),
  clearAsked: () => set({ askedIds: [] }),
}));

export function forgetLongChat(): void {
  useAgentStore.setState(({ usage }) => ({ usage: usage && { ...usage, isLongChat: false } }));
}

export async function readAgentConfig(signal?: AbortSignal): Promise<void> {
  try {
    const response = await fetch('/api/agent', { cache: 'no-store', signal });
    const { isConfigured, model, usage }: Pick<AgentStore, 'isConfigured' | 'model' | 'usage'> = await response.json();
    useAgentStore.setState(({ usage: known }) => ({
      isConfigured,
      model,
      usage: usage && { ...usage, isLongChat: known?.isLongChat },
    }));
  } catch {
  }
}
